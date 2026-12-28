import type { AuthError, User } from '@supabase/supabase-js';
import { create } from 'zustand';

import { legalVersion } from '@/data/legal';
import { isAdminSession } from '@/lib/admin';
import { adminCall } from '@/lib/adminCall';
import {
  emptyBag,
  loadBag,
  ownerOf,
  patchBag,
  pullRemoteBag,
  readSession,
  readUsers,
  writeSession,
  writeUsers,
  type Bag,
  type StoredSession,
} from '@/lib/account';
import { makeContact, pullContacts, readContacts, rememberContact, writeContacts } from '@/lib/contacts';
import { removeDesignFiles } from '@/lib/designRequests';
import { kv } from '@/lib/kv';
import { registerPush, removePush } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { refreshFromServer } from '@/lib/refresh';
import { deliveryError } from '@/lib/validate';
import { useAuctionStore } from '@/store/auctions';
import { useBidStore } from '@/store/bids';
import { useLiveStore } from '@/store/live';
import { useNoticeStore, welcomeNotices } from '@/store/notices';
import { useShopStore } from '@/store/shop';

export type Session = StoredSession;

type AuthState = {
  session: Session | null;
  // E-posta onayı bekleyen adres. Doldurulduğunda doğrulama ekranı açılır.
  pendingEmail: string | null;
  login: (email: string, password: string) => Promise<string | null>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    phone: string;
    address: string;
    terms: boolean;
  }) => Promise<string | null>;
  verifyEmail: (code: string) => Promise<string | null>;
  resendCode: () => Promise<string | null>;
  requestReset: (email: string) => Promise<string | null>;
  finishReset: (email: string, code: string, password: string) => Promise<string | null>;
  deleteAccount: (email: string, password: string) => Promise<string | null>;
  continueAsGuest: () => void;
  logout: () => void;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function applyBag(owner: string, bag: Bag | null) {
  const next = bag ?? { ...emptyBag(), notices: welcomeNotices() };
  useShopStore.getState().hydrate({
    favorites: next.favorites,
    cart: next.cart,
    packages: next.packages,
    savedPackages: next.savedPackages,
    orders: next.orders,
  });
  useNoticeStore.getState().hydrate(next.notices);
  useAuctionStore.getState().hydrate({
    watched: next.auctionWatched,
    reminded: next.auctionReminded,
  });
  useLiveStore.getState().hydrate({
    reminded: next.liveReminded,
  });
  useBidStore.getState().hydrate(next.bidLog);
  if (!bag) {
    patchBag(owner, next);
  }
}

function stamp(session: Omit<StoredSession, 'isAdmin'> & { isAdmin?: boolean }): StoredSession {
  const next: StoredSession = { ...session, isAdmin: Boolean(session.isAdmin) };
  return { ...next, isAdmin: isAdminSession(next) };
}

function openLocal(session: StoredSession, bag: Bag | null) {
  writeSession(session);
  useAuthStore.setState({ session });
  applyBag(ownerOf(session), bag);
}

async function openCloud(user: User, preferredName?: string) {
  let name =
    preferredName?.trim() ||
    (typeof user.user_metadata?.name === 'string' ? user.user_metadata.name : '') ||
    'Üye';
  // Profil okunamazsa cihazdaki son bilgi kullanılır.
  const known = readSession();
  const same = known?.userId === user.id ? known : null;
  let markedAdmin = same?.isAdmin === true;
  const withRole = await supabase!.from('profiles').select('name, is_admin').eq('id', user.id).maybeSingle();
  if (withRole.error) {
    const nameOnly = await supabase!.from('profiles').select('name').eq('id', user.id).maybeSingle();
    if (nameOnly.data && typeof nameOnly.data.name === 'string' && nameOnly.data.name.trim()) {
      name = nameOnly.data.name;
    }
  } else if (withRole.data) {
    if (typeof withRole.data.name === 'string' && withRole.data.name.trim()) {
      name = withRole.data.name;
    }
    markedAdmin = withRole.data.is_admin === true;
  }
  const session = stamp({
    name,
    email: user.email ?? null,
    isGuest: false,
    userId: user.id,
    isAdmin: markedAdmin,
  });
  writeSession(session);
  const bag = await pullRemoteBag(user.id);
  await pullContacts(user.id);
  useAuthStore.setState({ session, pendingEmail: null });
  applyBag(user.id, bag);
  void registerPush();
  void refreshFromServer();
}

let resetFor = '';
const offline = 'Sunucuya ulaşılamadı. İnterneti kontrol edip yeniden dene.';
const notBuilt = 'Uygulama sunucuya bağlı değil. Güncel sürümü yükleyip yeniden dene.';
// Sunucusuz yerel hesap yalnız geliştirme sırasında kullanılır.
const localAllowed = __DEV__;

function authMessage(error: AuthError) {
  if (error.name === 'AuthRetryableFetchError') {
    return offline;
  }
  if (error.status === 429) {
    return 'Çok sık denedin. Birkaç dakika sonra yeniden dene.';
  }
  switch (error.code) {
    case 'user_already_exists':
    case 'email_exists':
      return 'Bu e-posta ile kayıtlı bir hesap var.';
    case 'weak_password':
      return 'Bu şifre çok zayıf. Harf ve rakam içeren daha uzun bir şifre seç.';
    case 'same_password':
      return 'Yeni şifren eskisinden farklı olmalı.';
    case 'otp_expired':
      return 'Kod yanlış veya süresi dolmuş. Yeni kod isteyebilirsin.';
    case 'email_address_invalid':
      return 'Geçerli bir e-posta gir.';
    default:
      return 'İşlem tamamlanamadı. Biraz sonra yeniden dene.';
  }
}

function closeLocal() {
  writeSession(null);
  useAuthStore.setState({ session: null });
  useShopStore.getState().hydrate({ favorites: [], cart: [], packages: [], savedPackages: [], orders: [] });
  useNoticeStore.getState().hydrate(welcomeNotices());
  useAuctionStore.getState().hydrate({ watched: [], reminded: [] });
  useLiveStore.getState().hydrate({ reminded: [] });
  useBidStore.getState().hydrate([]);
}

// Açılışta sunucudaki oturumun hâlâ geçerli olduğunu doğrular. İnternet yoksa üye çıkarılmaz.
export async function restoreSession() {
  const stored = readSession();
  if (!supabase || !stored?.userId) {
    return;
  }
  const { data, error } = await supabase.auth.getSession();
  if (error || readSession()?.userId !== stored.userId) {
    return;
  }
  if (data.session?.user.id !== stored.userId) {
    closeLocal();
    return;
  }
  // Hesap başka yerden silindiyse ya da kapatıldıysa cihazdaki oturum da kapanır.
  const fresh = await supabase.auth.getUser();
  if (readSession()?.userId !== stored.userId) {
    return;
  }
  if (fresh.data.user) {
    await openCloud(fresh.data.user);
  } else if (fresh.error?.status === 401 || fresh.error?.status === 403) {
    closeLocal();
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
}

supabase?.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' && readSession()?.userId) {
    closeLocal();
  }
});

export const useAuthStore = create<AuthState>((set, get) => ({
  session: readSession(),
  pendingEmail: null,
  login: async (email, password) => {
    const normalized = email.trim().toLowerCase();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalized,
        password,
      });
      if (error?.code === 'email_not_confirmed') {
        set({ pendingEmail: normalized });
        return 'E-postanı doğrulaman gerekiyor.';
      }
      if (error && (error.name === 'AuthRetryableFetchError' || error.status === 429)) {
        return authMessage(error);
      }
      if (error || !data.user) {
        return 'E-posta veya şifre hatalı.';
      }
      await openCloud(data.user);
      return null;
    }
    if (!localAllowed) {
      return notBuilt;
    }
    const account = readUsers().find((item) => item.email === normalized);
    if (!account || account.password !== password) {
      return 'E-posta veya şifre hatalı.';
    }
    if (
      readContacts(account.email).length === 0 &&
      account.phone &&
      account.address &&
      account.phone.replace(/\D/g, '').length >= 10 &&
      account.address.trim().length >= 8
    ) {
      writeContacts(account.email, [makeContact(account.name, account.phone, account.address)]);
    }
    openLocal(
      stamp({ name: account.name, email: account.email, isGuest: false, userId: null }),
      loadBag(account.email),
    );
    return null;
  },
  register: async ({ name, email, password, phone, address, terms }) => {
    set({ pendingEmail: null });
    const trimmedName = name.trim();
    const normalized = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    const trimmedAddress = address.trim();
    if (trimmedName.length < 2) {
      return 'Ad soyad en az 2 karakter olmalı.';
    }
    if (!emailPattern.test(normalized)) {
      return 'Geçerli bir e-posta gir.';
    }
    if (password.length < 8) {
      return 'Şifre en az 8 karakter olmalı.';
    }
    const contactMessage = deliveryError({ name: trimmedName, phone: trimmedPhone, address: trimmedAddress });
    if (contactMessage) {
      return contactMessage;
    }
    if (!terms) {
      return 'Kayıt için koşulları onayla.';
    }
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: normalized,
        password,
        options: { data: { name: trimmedName, phone: trimmedPhone, address: trimmedAddress, terms: legalVersion } },
      });
      if (error) {
        return authMessage(error);
      }
      const identities = data.user?.identities ?? [];
      if (data.user && identities.length === 0) {
        return 'Bu e-posta ile kayıtlı bir hesap var.';
      }
      if (!data.user || !data.session) {
        // E-posta onayı açıksa üye, postasına gelen kodu yazınca giriş yapar.
        set({ pendingEmail: normalized });
        return null;
      }
      await openCloud(data.user, trimmedName);
      const session = useAuthStore.getState().session;
      if (session?.userId) {
        rememberContact(session.userId, { name: trimmedName, phone: trimmedPhone, address: trimmedAddress });
      }
      return null;
    }
    if (!localAllowed) {
      return notBuilt;
    }
    const users = readUsers();
    if (users.some((item) => item.email === normalized)) {
      return 'Bu e-posta ile kayıtlı bir hesap var.';
    }
    writeUsers([
      ...users,
      { name: trimmedName, email: normalized, password, phone: trimmedPhone, address: trimmedAddress },
    ]);
    writeContacts(normalized, [makeContact(trimmedName, trimmedPhone, trimmedAddress)]);
    openLocal(stamp({ name: trimmedName, email: normalized, isGuest: false, userId: null }), null);
    return null;
  },
  continueAsGuest: () => {
    const session = stamp({ name: 'Misafir', email: null, isGuest: true, userId: null });
    openLocal(session, loadBag(ownerOf(session)));
  },
  verifyEmail: async (code) => {
    const email = get().pendingEmail;
    if (!supabase || !email) {
      return offline;
    }
    if (code.length < 6) {
      return 'E-postadaki kodun tamamını yaz.';
    }
    const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' });
    if (error || !data.user) {
      return error ? authMessage(error) : offline;
    }
    await openCloud(data.user);
    return null;
  },
  resendCode: async () => {
    const email = get().pendingEmail;
    if (!supabase || !email) {
      return offline;
    }
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    return error ? authMessage(error) : null;
  },
  requestReset: async (email) => {
    const normalized = email.trim().toLowerCase();
    if (!emailPattern.test(normalized)) {
      return 'Geçerli bir e-posta gir.';
    }
    if (!supabase) {
      return notBuilt;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(normalized);
    return error ? authMessage(error) : null;
  },
  finishReset: async (email, code, password) => {
    if (!supabase) {
      return notBuilt;
    }
    if (password.length < 8) {
      return 'Şifre en az 8 karakter olmalı.';
    }
    const normalized = email.trim().toLowerCase();
    // Kod bir kez geçerlidir. Şifre reddedilirse ikinci denemede aynı oturumla devam edilir.
    const current = (await supabase.auth.getUser()).data.user;
    if (resetFor !== normalized || current?.email !== normalized) {
      if (code.length < 6) {
        return 'E-postadaki kodun tamamını yaz.';
      }
      const verified = await supabase.auth.verifyOtp({ email: normalized, token: code, type: 'recovery' });
      if (verified.error || !verified.data.user) {
        return verified.error ? authMessage(verified.error) : offline;
      }
      resetFor = normalized;
    }
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error || !data.user) {
      return error ? authMessage(error) : offline;
    }
    resetFor = '';
    await openCloud(data.user);
    return null;
  },
  deleteAccount: async (email, password) => {
    if (!supabase) {
      return notBuilt;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error || !data.user) {
      return error?.name === 'AuthRetryableFetchError' ? offline : 'E-posta veya şifre hatalı.';
    }
    const userId = data.user.id;
    const wasOpen = readSession()?.userId === userId;
    const message = (await removeDesignFiles()) ?? (await adminCall('delete_my_account')).message;
    if (message) {
      if (!wasOpen) {
        void supabase.auth.signOut({ scope: 'local' });
      }
      return message;
    }
    for (const key of kv.keys()) {
      if (key.includes(userId)) {
        kv.remove(key);
      }
    }
    if (wasOpen) {
      closeLocal();
    }
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return null;
  },
  logout: () => {
    const cloud = Boolean(readSession()?.userId);
    closeLocal();
    if (!supabase || !cloud) {
      return;
    }
    const client = supabase;
    // Bildirim kaydı oturum açıkken silinebilir, bu yüzden çıkıştan önce yapılır.
    void removePush()
      .catch(() => undefined)
      .then(() => client.auth.signOut({ scope: 'local' }));
  },
}));
