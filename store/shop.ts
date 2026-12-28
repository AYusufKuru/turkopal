import { uuid } from 'expo';
import { create } from 'zustand';

import { legalVersion } from '@/data/legal';
import { boxIdOf, packagePrice, packagePayload } from '@/data/packages';
import {
  activeStoneOption,
  getProduct,
  isKgProduct,
  isSoldOut,
  maxOrderQty,
  minOrderQty,
  unitPrice,
} from '@/data/products';
import {
  cacheBag,
  loadBag,
  normalizeOrders,
  ownerOf,
  patchBag,
  pullOrders,
  readSession,
  type BagOrder,
  type InvoiceInfo,
} from '@/lib/account';
import { rememberContact } from '@/lib/contacts';
import { kv } from '@/lib/kv';
import { supabase } from '@/lib/supabase';
import { cleanPhone, deliveryError } from '@/lib/validate';
import { useNoticeStore } from '@/store/notices';
import { shippingFor, useSettingsStore } from '@/store/settings';
import { useToastStore } from '@/store/toast';

type CartLine = {
  productId: string;
  qty: number;
  optionId?: string;
};

function sameLine(line: CartLine, productId: string, optionId?: string) {
  return line.productId === productId && (line.optionId ?? '') === (optionId ?? '');
}

export type ShopPackage = {
  id: string;
  name: string;
  stoneIds: string[];
  note: string;
  boxLabel: string;
  price: number;
};

export type PlaceOrderResult = { ok: true; id: string } | { ok: false; message: string; stale?: boolean };

type Delivery = {
  name: string;
  phone: string;
  address: string;
  invoice: InvoiceInfo;
  consent: boolean;
};

type ShopState = {
  favorites: string[];
  cart: CartLine[];
  packages: ShopPackage[];
  savedPackages: ShopPackage[];
  orders: BagOrder[];
  toggleFavorite: (productId: string) => void;
  addToCart: (productId: string, optionId?: string, qty?: number) => void;
  changeQty: (productId: string, delta: number, optionId?: string) => void;
  removeLine: (productId: string, optionId?: string) => void;
  addPackage: (input: Omit<ShopPackage, 'id'>) => void;
  removePackage: (id: string) => void;
  reorderPackage: (id: string) => void;
  removeSavedPackage: (id: string) => void;
  placeOrder: (input: Delivery) => Promise<PlaceOrderResult>;
  refreshOrders: () => Promise<void>;
  requestChange: (orderId: string, kind: 'iptal' | 'iade', note: string) => Promise<string | null>;
  hydrate: (bag: Pick<ShopState, 'favorites' | 'cart' | 'packages' | 'savedPackages' | 'orders'>) => void;
};

function initialShop() {
  const session = readSession();
  const bag = session ? loadBag(ownerOf(session)) : null;
  return {
    favorites: bag?.favorites ?? [],
    cart: bag?.cart ?? [],
    packages: bag?.packages ?? [],
    savedPackages: bag?.savedPackages ?? [],
    orders: bag?.orders ?? [],
  };
}

const initial = initialShop();

function saveShop() {
  const session = readSession();
  if (!session) {
    return;
  }
  const state = useShopStore.getState();
  patchBag(ownerOf(session), {
    favorites: state.favorites,
    cart: state.cart,
    packages: state.packages,
    savedPackages: state.savedPackages,
    orders: state.orders,
  });
}

const pendingKey = 'turkopal.pendingOrder';

// Cevap yolda kaybolursa aynı sipariş aynı anahtarla yeniden gider, sunucu ikinci kez açmaz.
function requestIdFor(content: string) {
  try {
    const saved = JSON.parse(kv.get(pendingKey) ?? 'null') as { id?: string; content?: string } | null;
    if (saved?.id && saved.content === content) {
      return saved.id;
    }
  } catch {
    // Bozuk kayıt yok sayılır, yeni anahtar üretilir.
  }
  const id = uuid.v4();
  kv.set(pendingKey, JSON.stringify({ id, content }));
  return id;
}

async function pullGuestOrders(orders: BagOrder[]) {
  const ids = orders.flatMap((item) => (item.requestId ? [item.requestId] : [])).slice(0, 50);
  if (!supabase || ids.length === 0) {
    return null;
  }
  const { data, error } = await supabase.rpc('track_orders', { p_request_ids: ids });
  if (error || !Array.isArray(data)) {
    return null;
  }
  const rows = new Map(normalizeOrders(data).map((row) => [row.id, row]));
  return orders.map((item) => ({ ...item, ...rows.get(item.id), requestId: item.requestId }));
}

export const useShopStore = create<ShopState>((set, get) => ({
  favorites: initial.favorites,
  cart: initial.cart,
  packages: initial.packages,
  savedPackages: initial.savedPackages,
  orders: initial.orders,
  toggleFavorite: (productId) => {
    set((state) => ({
      favorites: state.favorites.includes(productId)
        ? state.favorites.filter((id) => id !== productId)
        : [...state.favorites, productId],
    }));
    saveShop();
  },
  addToCart: (productId, optionId, qty) => {
    const product = getProduct(productId);
    const chosen = product ? (optionId ?? activeStoneOption(product)?.id) : optionId;
    if (product && isSoldOut(product)) {
      useToastStore.getState().show(`${product.name} tükendi`);
      return;
    }
    const floor = product ? minOrderQty(product) : 1;
    const top = product ? maxOrderQty(product) : 9999;
    const amount = Math.min(top, Math.max(floor, qty ?? floor));
    set((state) => {
      const existing = state.cart.find((line) => sameLine(line, productId, chosen));
      if (!existing) {
        return { cart: [...state.cart, { productId, qty: amount, optionId: chosen }] };
      }
      const nextQty = qty == null ? existing.qty + 1 : amount;
      return {
        cart: state.cart.map((line) =>
          sameLine(line, productId, chosen) ? { ...line, qty: Math.min(top, Math.max(floor, nextQty)) } : line,
        ),
      };
    });
    saveShop();
    const option = product ? activeStoneOption(product, chosen) : undefined;
    const label = option ? `${product?.name} · ${option.size} · ${option.weight}` : product?.name;
    useToastStore.getState().show(label ? `${label} sepete eklendi` : 'Sepete eklendi');
  },
  changeQty: (productId, delta, optionId) => {
    const product = getProduct(productId);
    // En az miktarı 1 olan ürün sıfıra inince sepetten çıkar.
    const least = product ? minOrderQty(product) : 1;
    const floor = least > 1 ? least : 0;
    const top = product ? maxOrderQty(product) : 9999;
    set((state) => ({
      cart: state.cart
        .map((line) => {
          if (!sameLine(line, productId, optionId)) {
            return line;
          }
          return { ...line, qty: Math.min(top, Math.max(floor, line.qty + delta)) };
        })
        .filter((line) => line.qty > 0),
    }));
    saveShop();
  },
  removeLine: (productId, optionId) => {
    set((state) => ({ cart: state.cart.filter((line) => !sameLine(line, productId, optionId)) }));
    saveShop();
  },
  addPackage: (input) => {
    const stamp = Date.now();
    set((state) => ({
      packages: [...state.packages, { ...input, id: `paket-${stamp}` }],
      savedPackages: [{ ...input, id: `kayit-${stamp}` }, ...state.savedPackages].slice(0, 24),
    }));
    saveShop();
    useToastStore.getState().show(`${input.name} sepete eklendi`);
  },
  removePackage: (id) => {
    set((state) => ({
      packages: state.packages.filter((item) => item.id !== id),
    }));
    saveShop();
  },
  reorderPackage: (id) => {
    const saved = get().savedPackages.find((item) => item.id === id);
    if (!saved) {
      return;
    }
    set((state) => ({
      packages: [
        ...state.packages,
        {
          id: `paket-${Date.now()}`,
          name: saved.name,
          stoneIds: saved.stoneIds,
          note: saved.note,
          boxLabel: saved.boxLabel,
          price: saved.price,
        },
      ],
    }));
    saveShop();
    useToastStore.getState().show(`${saved.name} sepete eklendi`);
  },
  removeSavedPackage: (id) => {
    set((state) => ({
      savedPackages: state.savedPackages.filter((item) => item.id !== id),
    }));
    saveShop();
  },
  placeOrder: async (input) => {
    const session = readSession();
    if (!supabase || !session) {
      return { ok: false, message: 'Sipariş sunucusuna ulaşılamıyor. Daha sonra tekrar dene.' };
    }
    const corporate = input.invoice.kind === 'kurumsal';
    const invoice: InvoiceInfo = corporate
      ? {
          kind: 'kurumsal',
          company: input.invoice.company.trim(),
          taxOffice: input.invoice.taxOffice.trim(),
          taxNumber: input.invoice.taxNumber.replace(/\D/g, ''),
          address: input.invoice.address.trim(),
        }
      : { kind: 'bireysel', company: '', taxOffice: '', taxNumber: '', address: '' };
    if (corporate) {
      if (invoice.company.length < 2) {
        return { ok: false, message: 'Firma unvanı gerekli.' };
      }
      if (invoice.taxOffice.length < 2) {
        return { ok: false, message: 'Vergi dairesi gerekli.' };
      }
      if (invoice.taxNumber.length !== 10 && invoice.taxNumber.length !== 11) {
        return { ok: false, message: 'Vergi numarası 10 veya 11 hane olmalı.' };
      }
    }
    const delivery = {
      name: (corporate ? invoice.company : input.name).trim(),
      phone: cleanPhone(input.phone) ?? input.phone,
      address: (corporate ? invoice.address : input.address).trim(),
    };
    const problem = deliveryError(delivery);
    if (problem) {
      return { ok: false, message: problem };
    }
    if (!input.consent) {
      return { ok: false, message: 'Ön bilgilendirme formunu ve satış sözleşmesini onayla.' };
    }
    const { cart, packages } = get();
    if (packages.some((item) => packagePrice(item) == null || !boxIdOf(item))) {
      return { ok: false, message: 'Bir paketteki taş artık satışta değil. Paketi sepetten çıkarıp yeniden oluştur.' };
    }
    let total = packages.reduce((sum, item) => sum + (packagePrice(item) ?? 0), 0);
    const items = cart.flatMap((line) => {
      const product = getProduct(line.productId);
      if (!product) {
        return [];
      }
      total += unitPrice(product, line.optionId) * line.qty;
      return [{ productId: line.productId, qty: line.qty }];
    });
    if (items.length === 0 && packages.length === 0) {
      return { ok: false, message: 'Sepetin boş.' };
    }
    total = Math.round(total * 100) / 100;
    total += shippingFor(total, useSettingsStore.getState().shop);
    if (session.userId) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user.id !== session.userId) {
        return { ok: false, message: 'Oturumun kapanmış. Çıkış yapıp yeniden giriş yap.' };
      }
    }

    const owner = ownerOf(session);
    const args = {
      p_items: items,
      p_packages: packages.map(packagePayload),
      p_consent: legalVersion,
      p_delivery: delivery,
      p_invoice: invoice,
      p_expected_total: Math.round(total * 100) / 100,
    };
    const requestId = requestIdFor(JSON.stringify([owner, args]));
    const { data, error } = await supabase.rpc('place_order', { p_request_id: requestId, ...args });
    if (error || !data) {
      return { ok: false, message: 'Sipariş gönderilemedi. İnternetini kontrol edip tekrar dene.' };
    }
    const result = data as { ok: boolean; message?: string; reason?: string; order?: BagOrder };
    const [order] = normalizeOrders([result.order]);
    if (!result.ok || !order) {
      return {
        ok: false,
        message: result.message ?? 'Sipariş gönderilemedi. Tekrar dene.',
        stale: result.reason === 'catalog',
      };
    }

    kv.remove(pendingKey);
    if (!session.userId) {
      order.requestId = requestId;
    }
    set((state) => ({
      orders: [order, ...state.orders.filter((item) => item.id !== order.id)],
      cart: state.cart.filter((line) => !items.some((item) => item.productId === line.productId)),
      packages: state.packages.filter((item) => !packages.some((sent) => sent.id === item.id)),
    }));
    saveShop();
    rememberContact(owner, delivery);
    useNoticeStore.getState().push({
      title: 'Siparişin alındı',
      body: `${order.id} numaralı sipariş hazırlanıyor.`,
      link: { screen: 'siparis', id: order.id },
    });
    return { ok: true, id: order.id };
  },
  requestChange: async (orderId, kind, note) => {
    const order = get().orders.find((item) => item.id === orderId);
    const failed = 'Talep gönderilemedi. İnternetini kontrol edip tekrar dene.';
    if (!supabase || !order) {
      return failed;
    }
    const { data, error } = await supabase.rpc('request_order_change', {
      p_order_id: orderId,
      p_request_id: order.requestId ?? null,
      p_kind: kind,
      p_note: note,
    });
    const result = data as { ok?: boolean; message?: string } | null;
    if (error || !result?.ok) {
      return result?.message ?? failed;
    }
    await get().refreshOrders();
    return null;
  },
  refreshOrders: async () => {
    const session = readSession();
    if (!session) {
      return;
    }
    const owner = ownerOf(session);
    const orders = session.userId ? await pullOrders(session.userId) : await pullGuestOrders(get().orders);
    const now = readSession();
    if (!orders || !now || ownerOf(now) !== owner) {
      return;
    }
    set({ orders });
    cacheBag(owner, { orders });
  },
  hydrate: (bag) =>
    set({
      favorites: bag.favorites,
      cart: bag.cart,
      packages: bag.packages,
      savedPackages: bag.savedPackages,
      orders: bag.orders,
    }),
}));

export function selectCartCount(state: ShopState) {
  return (
    state.cart.reduce((sum, line) => {
      const product = getProduct(line.productId);
      return sum + (product && isKgProduct(product) ? 1 : line.qty);
    }, 0) + state.packages.length
  );
}
