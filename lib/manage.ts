import { isAdminSession } from '@/lib/admin';
import { adminCall } from '@/lib/adminCall';
import {
  listBagOwners,
  loadBag,
  moveBag,
  ownerOf,
  patchBag,
  readSession,
  readUsers,
  removeBag,
  writeSession,
  writeUsers,
  type BagPackage,
} from '@/lib/account';
import { moveContacts, removeContacts } from '@/lib/contacts';
import { removeDesignFiles } from '@/lib/designRequests';
import { customerLabel, listManagedOrders } from '@/lib/orders';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';
import { useShopStore } from '@/store/shop';

export type ManagedMember = {
  id: string;
  source: 'local' | 'remote' | 'guest';
  owner: string;
  name: string;
  email: string | null;
  isAdmin: boolean;
  isBlocked: boolean;
  orders: number;
  packages: number;
  cart: number;
  favorites: number;
};

export type ManagedPackage = {
  owner: string;
  customer: string;
  item: BagPackage;
};

type RemoteMember = {
  userId?: string;
  name?: string;
  email?: string;
  isAdmin?: boolean;
  isBlocked?: boolean;
  orderCount?: number;
  packages?: unknown;
  cart?: unknown;
  favorites?: unknown;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function bagCounts(owner: string) {
  const bag = loadBag(owner);
  return {
    orders: bag?.orders.length ?? 0,
    packages: bag?.packages.length ?? 0,
    cart: bag?.cart.reduce((sum, line) => sum + line.qty, 0) ?? 0,
    favorites: bag?.favorites.length ?? 0,
  };
}

function localMembers() {
  const rows: ManagedMember[] = readUsers().map((account) => ({
    id: `local:${account.email}`,
    source: 'local' as const,
    owner: account.email,
    name: account.name,
    email: account.email,
    isAdmin: false,
    isBlocked: false,
    ...bagCounts(account.email),
  }));
  const guest = bagCounts('guest');
  if (guest.orders || guest.packages || guest.cart || guest.favorites) {
    rows.push({
      id: 'guest',
      source: 'guest',
      owner: 'guest',
      name: 'Misafir',
      email: null,
      isAdmin: false,
      isBlocked: false,
      ...guest,
    });
  }
  return rows;
}

function localPackages() {
  const rows: ManagedPackage[] = [];
  for (const owner of listBagOwners()) {
    const bag = loadBag(owner);
    if (!bag) {
      continue;
    }
    for (const item of bag.packages) {
      if (!item?.id) {
        continue;
      }
      rows.push({ owner, customer: customerLabel(owner), item });
    }
  }
  return rows;
}

function quantityCount(value: unknown) {
  if (!Array.isArray(value)) {
    return 0;
  }
  return value.reduce((sum, item) => {
    if (!item || typeof item !== 'object') {
      return sum + 1;
    }
    const qty = (item as { qty?: unknown }).qty;
    return sum + (typeof qty === 'number' && qty > 0 ? qty : 1);
  }, 0);
}

function normalizePackages(value: unknown): BagPackage[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return [];
    }
    const pack = item as BagPackage;
    if (!pack.id || !pack.name) {
      return [];
    }
    return [pack];
  });
}

function mergeMembers(local: ManagedMember[], groups: RemoteMember[]) {
  const remoteEmails = new Set(
    groups.map((group) => group.email?.trim().toLowerCase()).filter((email): email is string => Boolean(email)),
  );
  const rows: ManagedMember[] = [];
  for (const group of groups) {
    const owner = group.userId;
    if (!owner) {
      continue;
    }
    const email = group.email?.trim().toLowerCase() || null;
    const localBag = bagCounts(owner);
    const packages = normalizePackages(group.packages).length;
    rows.push({
      id: `remote:${owner}`,
      source: 'remote',
      owner,
      name: group.name?.trim() || 'Üye',
      email,
      isAdmin: group.isAdmin === true,
      isBlocked: group.isBlocked === true,
      orders: group.orderCount ?? 0,
      packages: Math.max(packages, localBag.packages),
      cart: Math.max(quantityCount(group.cart), localBag.cart),
      favorites: Math.max(Array.isArray(group.favorites) ? group.favorites.length : 0, localBag.favorites),
    });
  }
  for (const item of local) {
    if (item.email && remoteEmails.has(item.email)) {
      continue;
    }
    rows.push(item);
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

function mergePackages(local: ManagedPackage[], groups: RemoteMember[]) {
  const map = new Map(local.map((row) => [`${row.owner}:${row.item.id}`, row]));
  for (const group of groups) {
    if (!group.userId) {
      continue;
    }
    for (const item of normalizePackages(group.packages)) {
      map.set(`${group.userId}:${item.id}`, {
        owner: group.userId,
        customer: group.name?.trim() || customerLabel(group.userId),
        item,
      });
    }
  }
  return [...map.values()].sort((a, b) => a.item.name.localeCompare(b.item.name, 'tr'));
}

export async function loadManaged() {
  const session = readSession();
  let members = localMembers();
  let packages = localPackages();
  let note: string | null = null;
  if (supabase && isAdminSession(session)) {
    const { data, error } = await supabase.rpc('admin_list_directory');
    if (error) {
      const failure = rpcFailure(error);
      if (failure !== 'missing') {
        note = failure;
      }
    } else if (Array.isArray(data)) {
      const groups = data as RemoteMember[];
      members = mergeMembers(members, groups);
      packages = mergePackages(packages, groups);
    }
  }
  const managed = await listManagedOrders();
  return { members, orders: managed.orders, packages, note: note ?? managed.note };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function rpcFailure(error: { message?: string; code?: string }) {
  const message = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase();
  if (
    message.includes('pgrst202') ||
    message.includes('schema cache') ||
    message.includes('could not find the function') ||
    message.includes('42883')
  ) {
    return 'missing' as const;
  }
  if (message.includes('yetkisiz')) {
    return 'Bu hesap sunucuda yönetici değil.';
  }
  if (message.includes('e-posta kayıtlı') || message.includes('already')) {
    return 'Bu e-posta ile kayıtlı bir hesap var.';
  }
  if (message.includes('kendi hesab')) {
    return 'Açık oturumun hesabı silinemez.';
  }
  if (message.includes('şifre')) {
    return 'Şifre en az 6 karakter olmalı.';
  }
  if (message.includes('e-posta')) {
    return 'Geçerli bir e-posta gir.';
  }
  if (message.includes('ad kısa')) {
    return 'Ad soyad en az 2 karakter olmalı.';
  }
  return 'Sunucu kaydı güncellenemedi.';
}

function isSelf(owner: string, email: string | null) {
  const session = readSession();
  if (!session || session.isGuest) {
    return false;
  }
  if (session.userId && session.userId === owner) {
    return true;
  }
  return session.email != null && (session.email === owner || session.email === email);
}

function refreshSession(name: string, email: string) {
  const session = readSession();
  if (!session) {
    return;
  }
  const next = { ...session, name, email };
  writeSession(next);
  useAuthStore.setState({ session: next });
}

function reflectShop(owner: string) {
  const session = readSession();
  if (!session || ownerOf(session) !== owner) {
    return;
  }
  const bag = loadBag(owner);
  if (!bag) {
    useShopStore.setState({ favorites: [], cart: [], packages: [], savedPackages: [], orders: [] });
    return;
  }
  useShopStore.setState({
    favorites: bag.favorites,
    cart: bag.cart,
    packages: bag.packages,
    savedPackages: bag.savedPackages,
    orders: bag.orders,
  });
}

async function pushRemote(name: string, args: Record<string, unknown>, owner: string) {
  const session = readSession();
  if (!supabase || !session?.userId || !isUuid(owner) || !isAdminSession(session) || session.userId === owner) {
    return null;
  }
  const { error } = await supabase.rpc(name, args);
  if (!error) {
    return null;
  }
  const failure = rpcFailure(error);
  return failure === 'missing' ? null : failure;
}

export async function updateMember(member: ManagedMember, input: { name: string; email: string; password: string }) {
  if (member.source === 'guest') {
    return 'Misafir kaydının adı değişmez. Sepeti ve favorileri temizlenebilir.';
  }
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  if (name.length < 2) {
    return 'Ad soyad en az 2 karakter olmalı.';
  }
  if (!emailPattern.test(email)) {
    return 'Geçerli bir e-posta gir.';
  }
  if (password && password.length < 6) {
    return 'Şifre en az 6 karakter olmalı.';
  }
  const users = readUsers();
  if (users.some((item) => item.email === email && item.email !== member.email)) {
    return 'Bu e-posta ile kayıtlı bir hesap var.';
  }
  if (member.source === 'remote' && supabase && isUuid(member.owner)) {
    const { error } = await supabase.rpc('admin_update_member', {
      target_user: member.owner,
      next_name: name,
      next_email: email,
      next_password: password,
    });
    if (error) {
      const failure = rpcFailure(error);
      if (failure !== 'missing') {
        return failure;
      }
    }
  }
  if (member.email) {
    writeUsers(
      users.map((item) =>
        item.email === member.email ? { ...item, name, email, password: password || item.password } : item,
      ),
    );
    if (member.email !== email) {
      moveBag(member.email, email);
      moveContacts(member.email, email);
    }
  }
  if (isSelf(member.owner, member.email)) {
    refreshSession(name, email);
  }
  return null;
}

export async function deleteMember(member: ManagedMember) {
  if (isSelf(member.owner, member.email)) {
    return 'Açık oturumun hesabı silinemez.';
  }
  if (member.source === 'guest') {
    removeBag('guest');
    removeContacts('guest');
    return null;
  }
  if (member.source === 'remote' && supabase && isUuid(member.owner)) {
    const kept = await removeDesignFiles(member.owner);
    if (kept) {
      return kept;
    }
    const { error } = await supabase.rpc('admin_delete_member', { target_user: member.owner });
    if (error) {
      const failure = rpcFailure(error);
      if (failure !== 'missing') {
        return failure;
      }
    }
    removeBag(member.owner);
    removeContacts(member.owner);
  }
  if (member.email) {
    writeUsers(readUsers().filter((item) => item.email !== member.email));
    removeBag(member.email);
    removeContacts(member.email);
  }
  return null;
}

export async function setMemberBlocked(member: ManagedMember, blocked: boolean) {
  return (await adminCall('admin_set_blocked', { target_user: member.owner, p_blocked: blocked })).message;
}

export async function clearMemberList(owner: string, list: 'cart' | 'favorites') {
  const bag = loadBag(owner);
  if (bag) {
    patchBag(owner, list === 'cart' ? { cart: [] } : { favorites: [] });
    reflectShop(owner);
  }
  return pushRemote('admin_clear_member_list', { target_user: owner, list_name: list }, owner);
}

export async function updateManagedPackage(
  row: ManagedPackage,
  input: { name: string; note: string; price: number },
) {
  const name = input.name.trim();
  const note = input.note.trim();
  if (name.length < 2) {
    return 'Paket adı en az 2 karakter olmalı.';
  }
  if (!Number.isFinite(input.price) || input.price < 0) {
    return 'Tutar 0 veya daha büyük olmalı.';
  }
  const bag = loadBag(row.owner);
  if (bag) {
    patchBag(row.owner, {
      packages: bag.packages.map((item) => (item.id === row.item.id ? { ...item, name, note, price: input.price } : item)),
    });
    reflectShop(row.owner);
  }
  return pushRemote(
    'admin_update_package',
    {
      target_user: row.owner,
      package_id: row.item.id,
      next_name: name,
      next_note: note,
      next_price: input.price,
    },
    row.owner,
  );
}

export async function deleteManagedPackage(row: ManagedPackage) {
  const bag = loadBag(row.owner);
  if (bag) {
    patchBag(row.owner, { packages: bag.packages.filter((item) => item.id !== row.item.id) });
    reflectShop(row.owner);
  }
  return pushRemote('admin_delete_package', { target_user: row.owner, package_id: row.item.id }, row.owner);
}
