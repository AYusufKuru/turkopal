import type { AdminSection } from '@/lib/adminSections';
import { kv } from '@/lib/kv';
import { supabase } from '@/lib/supabase';

export type NoticeLink =
  | { screen: 'lot'; id: string }
  | { screen: 'yayin'; id: string }
  | { screen: 'canli' }
  | { screen: 'siparis'; id: string }
  | { screen: 'yonetim'; bolum?: AdminSection }
  | { screen: 'magaza' };

export type BagNotice = {
  id: string;
  title: string;
  body: string;
  at: number;
  read: boolean;
  link?: NoticeLink;
};

export type BagPackage = {
  id: string;
  name: string;
  stoneIds: string[];
  note: string;
  boxLabel: string;
  price: number;
};

export const orderStatuses = [
  'Hazırlanıyor',
  'Hazır',
  'Kargoya verildi',
  'Teslim edildi',
  'İptal edildi',
  'İade edildi',
] as const;

export type OrderStatus = (typeof orderStatuses)[number];

// Siparişin sırayla geçtiği adımlar
export const orderSteps = ['Hazırlanıyor', 'Hazır', 'Kargoya verildi', 'Teslim edildi'] as const;

// Kayıttaki ad değişmez, ekranda daha anlaşılır olanı yazılır.
export function statusLabel(status: OrderStatus) {
  return status === 'Kargoya verildi' ? 'Yola çıktı' : status;
}

export type InvoiceInfo = {
  kind: 'bireysel' | 'kurumsal';
  company: string;
  taxOffice: string;
  taxNumber: string;
  address: string;
};

// Müşterinin iptal veya iade talebi ve mağazanın cevabı.
export type OrderRequest = {
  kind: 'iptal' | 'iade';
  note: string;
  status: 'bekliyor' | 'onaylandı' | 'reddedildi';
  at: number;
  reply: string;
};

export type BagOrder = {
  id: string;
  createdAt: number;
  total: number;
  address: string;
  status: OrderStatus;
  invoice?: InvoiceInfo;
  lines: { title: string; detail: string; qty: number; price: number }[];
  source?: 'magaza' | 'canli' | 'sureli';
  shipping?: number;
  carrier?: string;
  trackingNo?: string;
  deliveredAt?: number | null;
  request?: OrderRequest | null;
  // Her durumun ne zaman başladığı
  history?: { status: OrderStatus; at: number }[];
  // Misafir siparişinin durumunu sunucudan okumak için bu cihazda saklanır.
  requestId?: string;
};

export type BidEntry = {
  kind: 'lot' | 'live';
  id: string;
  amount: number;
  at: number;
  title?: string;
};

export type Bag = {
  favorites: string[];
  cart: { productId: string; qty: number; optionId?: string }[];
  packages: BagPackage[];
  savedPackages: BagPackage[];
  orders: BagOrder[];
  notices: BagNotice[];
  auctionWatched: string[];
  auctionReminded: string[];
  liveReminded: string[];
  bidLog: BidEntry[];
};

export type StoredSession = {
  name: string;
  email: string | null;
  isGuest: boolean;
  userId: string | null;
  isAdmin: boolean;
};

export type StoredAccount = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  address?: string;
};

const usersKey = 'turkopal.users';
const sessionKey = 'turkopal.session';

export function emptyBag(): Bag {
  return {
    favorites: [],
    cart: [],
    packages: [],
    savedPackages: [],
    orders: [],
    notices: [],
    auctionWatched: [],
    auctionReminded: [],
    liveReminded: [],
    bidLog: [],
  };
}

export function ownerOf(session: StoredSession) {
  if (session.userId) {
    return session.userId;
  }
  if (session.isGuest || !session.email) {
    return 'guest';
  }
  return session.email;
}

export function readUsers() {
  const raw = kv.get(usersKey);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as StoredAccount[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeUsers(accounts: StoredAccount[]) {
  kv.set(usersKey, JSON.stringify(accounts));
}

export function readSession(): StoredSession | null {
  const raw = kv.get(sessionKey);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed || typeof parsed.name !== 'string') {
      return null;
    }
    return {
      name: parsed.name,
      email: parsed.email ?? null,
      isGuest: Boolean(parsed.isGuest),
      userId: parsed.userId ?? null,
      isAdmin: Boolean(parsed.isAdmin),
    };
  } catch {
    return null;
  }
}

export function writeSession(session: StoredSession | null) {
  if (!session) {
    kv.remove(sessionKey);
    return;
  }
  kv.set(sessionKey, JSON.stringify(session));
}

export function loadBag(owner: string): Bag | null {
  const raw = kv.get(bagKey(owner));
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<Bag>;
    const empty = emptyBag();
    return {
      favorites: parsed.favorites ?? empty.favorites,
      cart: parsed.cart ?? empty.cart,
      packages: parsed.packages ?? empty.packages,
      savedPackages: parsed.savedPackages ?? empty.savedPackages,
      orders: normalizeOrders(parsed.orders),
      notices: parsed.notices ?? empty.notices,
      auctionWatched: parsed.auctionWatched ?? empty.auctionWatched,
      auctionReminded: parsed.auctionReminded ?? empty.auctionReminded,
      liveReminded: parsed.liveReminded ?? empty.liveReminded,
      bidLog: parsed.bidLog ?? empty.bidLog,
    };
  } catch {
    return null;
  }
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

// Sunucudan gelen veriyi yalnız cihaza yazar, geri göndermez.
export function cacheBag(owner: string, patch: Partial<Bag>) {
  const next = { ...(loadBag(owner) ?? emptyBag()), ...patch };
  kv.set(bagKey(owner), JSON.stringify(next));
}

export function patchBag(owner: string, patch: Partial<Bag>) {
  cacheBag(owner, patch);
  if (syncTimer) {
    clearTimeout(syncTimer);
  }
  syncTimer = setTimeout(() => {
    void syncRemote(owner);
  }, 250);
}

async function syncRemote(owner: string) {
  if (!supabase) {
    return;
  }
  const session = readSession();
  if (!session?.userId || session.userId !== owner) {
    return;
  }
  const bag = loadBag(owner) ?? emptyBag();
  // Siparişler ve bildirimler burada yazılmaz. Siparişi yalnız sunucu açar, bildirimi sync_notices birleştirir.
  await supabase.from('bags').upsert({
    user_id: owner,
    favorites: bag.favorites,
    cart: bag.cart,
    packages: bag.packages,
    auction_watched: bag.auctionWatched,
    auction_reminded: bag.auctionReminded,
    live_reminded: bag.liveReminded,
    bid_log: bag.bidLog,
  });
  await supabase.from('bags').update({ saved_packages: bag.savedPackages }).eq('user_id', owner);
  await pullNotices(owner, bag.notices);
}

// Cihazdaki bildirimleri sunucuya ekler ve birleşmiş listeyi geri verir.
export async function pullNotices(userId: string, local: BagNotice[]): Promise<BagNotice[] | null> {
  if (!supabase || readSession()?.userId !== userId) {
    return null;
  }
  const { data, error } = await supabase.rpc('sync_notices', { p_notices: local });
  return error || !Array.isArray(data) ? null : (data as BagNotice[]);
}

export async function pullOrders(userId: string): Promise<BagOrder[] | null> {
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase
    .from('orders')
    .select('id, created_at, total, shipping, address, status, invoice, lines, source, carrier, tracking_no, delivered_at, request, history')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error || !Array.isArray(data)) {
    return null;
  }
  return normalizeOrders(
    data.map((row) => ({
      id: row.id,
      createdAt: Date.parse(row.created_at),
      total: Number(row.total),
      address: row.address,
      status: row.status,
      invoice: row.invoice,
      lines: row.lines,
      source: row.source,
      shipping: Number(row.shipping),
      carrier: row.carrier,
      trackingNo: row.tracking_no,
      deliveredAt: row.delivered_at ? Date.parse(row.delivered_at) : null,
      request: row.request,
      history: row.history,
    })),
  );
}

export async function pullRemoteBag(userId: string) {
  const local = loadBag(userId);
  if (!supabase) {
    return local;
  }
  const [{ data, error }, orders] = await Promise.all([
    supabase.from('bags').select('*').eq('user_id', userId).maybeSingle(),
    pullOrders(userId),
  ]);
  if (error || !data) {
    return local;
  }
  const bag: Bag = {
    favorites: data.favorites ?? local?.favorites ?? [],
    cart: data.cart ?? local?.cart ?? [],
    packages: data.packages ?? local?.packages ?? [],
    savedPackages: mergeSaved(data.saved_packages, local?.savedPackages ?? []),
    orders: orders ?? local?.orders ?? [],
    notices: data.notices ?? local?.notices ?? [],
    auctionWatched: data.auction_watched ?? local?.auctionWatched ?? [],
    auctionReminded: data.auction_reminded ?? local?.auctionReminded ?? [],
    liveReminded: data.live_reminded ?? local?.liveReminded ?? [],
    bidLog: data.bid_log ?? local?.bidLog ?? [],
  };
  kv.set(bagKey(userId), JSON.stringify(bag));
  return bag;
}

function mergeSaved(remote: unknown, local: BagPackage[]) {
  if (!Array.isArray(remote) || remote.length === 0) {
    return local;
  }
  const rows = remote.flatMap((item) => (isBagPackage(item) ? [item] : []));
  if (rows.length === 0) {
    return local;
  }
  const seen = new Set(rows.map((item) => item.id));
  return [...rows, ...local.filter((item) => !seen.has(item.id))].slice(0, 24);
}

function isBagPackage(value: unknown): value is BagPackage {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as BagPackage;
  return typeof item.id === 'string' && typeof item.name === 'string' && Array.isArray(item.stoneIds);
}

export function normalizeOrders(value: unknown): BagOrder[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return [];
    }
    const order = item as BagOrder;
    const status = orderStatuses.includes(order.status) ? order.status : 'Hazırlanıyor';
    return [
      {
        ...order,
        status,
        lines: Array.isArray(order.lines) ? order.lines : [],
        history: Array.isArray(order.history) ? order.history : [],
      },
    ];
  });
}

function bagKey(owner: string) {
  return `turkopal.bag.${owner}`;
}

export function listBagOwners() {
  const prefix = 'turkopal.bag.';
  return kv.keys().flatMap((key) => (key.startsWith(prefix) ? [key.slice(prefix.length)] : []));
}

export function removeBag(owner: string) {
  kv.remove(bagKey(owner));
}

export function moveBag(from: string, to: string) {
  if (from === to) {
    return;
  }
  const raw = kv.get(bagKey(from));
  if (raw) {
    kv.set(bagKey(to), raw);
  }
  kv.remove(bagKey(from));
}
