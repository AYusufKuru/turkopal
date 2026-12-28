import { readUsers, writeUsers } from '@/lib/account';
import { kv } from '@/lib/kv';
import { supabase } from '@/lib/supabase';
import { deliveryError } from '@/lib/validate';

export type DeliveryContact = {
  id: string;
  name: string;
  phone: string;
  address: string;
};

function storageKey(owner: string) {
  return `turkopal.contacts.${owner}`;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function contactKey(item: { phone: string; address: string }) {
  return `${item.phone.replace(/\D/g, '')}|${item.address.trim().toLocaleLowerCase('tr')}`;
}

export function makeContact(name: string, phone: string, address: string): DeliveryContact {
  return {
    id: `adres-${Date.now()}`,
    name: name.trim(),
    phone: phone.trim(),
    address: address.trim(),
  };
}

export function normalizeContacts(value: unknown): DeliveryContact[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return [];
    }
    const row = item as Partial<DeliveryContact>;
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const phone = typeof row.phone === 'string' ? row.phone.trim() : '';
    const address = typeof row.address === 'string' ? row.address.trim() : '';
    if (name.length < 2 || phone.replace(/\D/g, '').length < 10 || address.length < 8) {
      return [];
    }
    return [{ id: typeof row.id === 'string' && row.id ? row.id : `adres-${name.length}${phone.length}`, name, phone, address }];
  });
}

export function readContacts(owner: string) {
  const raw = kv.get(storageKey(owner));
  if (!raw) {
    return [];
  }
  try {
    return normalizeContacts(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeContacts(owner: string, contacts: DeliveryContact[]) {
  kv.set(storageKey(owner), JSON.stringify(contacts.slice(0, 12)));
}

function mergeContacts(primary: DeliveryContact[], extra: DeliveryContact[]) {
  const seen = new Set<string>();
  const rows: DeliveryContact[] = [];
  for (const item of [...primary, ...extra]) {
    const key = contactKey(item);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    rows.push(item);
  }
  return rows.slice(0, 12);
}

function mirrorLocalAccount(owner: string, contacts: DeliveryContact[]) {
  if (isUuid(owner)) {
    return;
  }
  const first = contacts[0];
  const users = readUsers();
  if (!users.some((item) => item.email === owner)) {
    return;
  }
  writeUsers(
    users.map((item) =>
      item.email === owner
        ? { ...item, phone: first?.phone ?? item.phone, address: first?.address ?? item.address }
        : item,
    ),
  );
}

export async function pullContacts(owner: string) {
  const local = readContacts(owner);
  if (!supabase || !isUuid(owner)) {
    return local;
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('name, phone, address, contacts')
    .eq('id', owner)
    .maybeSingle();
  if (error || !data) {
    return local;
  }
  const remote = normalizeContacts(data.contacts);
  const phone = typeof data.phone === 'string' ? data.phone : '';
  const address = typeof data.address === 'string' ? data.address : '';
  const name = typeof data.name === 'string' && data.name.trim() ? data.name : 'Üye';
  if (remote.length === 0 && phone.replace(/\D/g, '').length >= 10 && address.trim().length >= 8) {
    remote.push(makeContact(name, phone, address));
  }
  const merged = mergeContacts(remote, local);
  writeContacts(owner, merged);
  return merged;
}

export async function pushContacts(owner: string, contacts: DeliveryContact[]) {
  const next = contacts.slice(0, 12);
  writeContacts(owner, next);
  mirrorLocalAccount(owner, next);
  if (!supabase || !isUuid(owner)) {
    return;
  }
  const first = next[0];
  await supabase
    .from('profiles')
    .update({
      phone: first?.phone ?? '',
      address: first?.address ?? '',
      contacts: next,
    })
    .eq('id', owner);
}

export function addContact(owner: string, input: { name: string; phone: string; address: string }) {
  const message = deliveryError(input);
  if (message) {
    return message;
  }
  const next = makeContact(input.name, input.phone, input.address);
  const current = readContacts(owner);
  if (current.length >= 12) {
    return 'En fazla 12 adres ekleyebilirsin.';
  }
  if (current.some((item) => contactKey(item) === contactKey(next))) {
    return 'Bu adres zaten kayıtlı.';
  }
  void pushContacts(owner, [...current, next]);
  return null;
}

export function updateContact(owner: string, id: string, input: { name: string; phone: string; address: string }) {
  const message = deliveryError(input);
  if (message) {
    return message;
  }
  const current = readContacts(owner);
  if (!current.some((item) => item.id === id)) {
    return 'Adres bulunamadı.';
  }
  const next = { id, name: input.name.trim(), phone: input.phone.trim(), address: input.address.trim() };
  if (current.some((item) => item.id !== id && contactKey(item) === contactKey(next))) {
    return 'Bu adres zaten kayıtlı.';
  }
  void pushContacts(
    owner,
    current.map((item) => (item.id === id ? next : item)),
  );
  return null;
}

export function deleteContact(owner: string, id: string) {
  const current = readContacts(owner);
  if (current.length <= 1) {
    return 'En az bir adres kalmalı.';
  }
  void pushContacts(
    owner,
    current.filter((item) => item.id !== id),
  );
  return null;
}

export function rememberContact(owner: string, input: { name: string; phone: string; address: string }) {
  const next = makeContact(input.name, input.phone, input.address);
  if (next.name.length < 2 || next.phone.replace(/\D/g, '').length < 10 || next.address.length < 8) {
    return readContacts(owner);
  }
  const current = readContacts(owner);
  if (current.some((item) => contactKey(item) === contactKey(next))) {
    return current;
  }
  const contacts = [next, ...current].slice(0, 12);
  void pushContacts(owner, contacts);
  return contacts;
}

export function moveContacts(from: string, to: string) {
  if (from === to) {
    return;
  }
  const rows = readContacts(from);
  if (rows.length === 0) {
    return;
  }
  writeContacts(to, mergeContacts(readContacts(to), rows));
  kv.remove(storageKey(from));
}

export function removeContacts(owner: string) {
  kv.remove(storageKey(owner));
}
