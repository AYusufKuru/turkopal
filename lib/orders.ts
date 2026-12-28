import { isAdminSession } from '@/lib/admin';
import { normalizeOrders, readSession, readUsers, type BagOrder, type OrderStatus } from '@/lib/account';
import { adminCall } from '@/lib/adminCall';
import { supabase } from '@/lib/supabase';

export type ManagedOrder = {
  owner: string;
  customer: string;
  order: BagOrder;
};

export function customerLabel(owner: string) {
  if (owner === 'guest') {
    return 'Misafir';
  }
  const account = readUsers().find((item) => item.email === owner);
  if (account) {
    return account.name;
  }
  if (owner.includes('@')) {
    return owner;
  }
  return 'Üye';
}

export async function listManagedOrders(): Promise<{ orders: ManagedOrder[]; note: string | null }> {
  if (!supabase || !isAdminSession(readSession())) {
    return { orders: [], note: null };
  }
  const { data, error } = await supabase.rpc('admin_list_orders');
  if (error || !Array.isArray(data)) {
    return { orders: [], note: 'Siparişler sunucudan alınamadı. Tekrar dene.' };
  }
  const orders = (data as { userId?: string | null; name?: string; order?: unknown }[]).flatMap((row) =>
    normalizeOrders([row.order]).map((order) => ({
      owner: row.userId ?? 'guest',
      customer: `${row.name?.trim() || 'Üye'}${row.userId ? '' : ' (misafir)'}`,
      order,
    })),
  );
  return { orders, note: null };
}

async function run(name: string, args: Record<string, unknown>) {
  return (await adminCall(name, args)).message;
}

export async function updateOrderStatus(orderId: string, status: OrderStatus, carrier?: string, tracking?: string) {
  return run('admin_set_order_status', {
    p_order_id: orderId,
    p_status: status,
    p_carrier: carrier ?? null,
    p_tracking: tracking ?? null,
  });
}

export async function answerOrderRequest(orderId: string, approve: boolean, reply: string) {
  return run('admin_answer_order_request', { p_order_id: orderId, p_approve: approve, p_reply: reply });
}

export async function updateManagedAddress(order: ManagedOrder, address: string) {
  const next = address.trim();
  if (next.length < 3) {
    return 'Adres en az 3 karakter olmalı.';
  }
  return run('admin_update_order', { p_order_id: order.order.id, p_address: next });
}

export async function deleteManagedOrder(order: ManagedOrder) {
  return run('admin_delete_order', { p_order_id: order.order.id });
}
