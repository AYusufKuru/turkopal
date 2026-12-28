import { create } from 'zustand';

import type { LiveHighlight } from '@/data/live';
import { adminCall } from '@/lib/adminCall';
import { kv } from '@/lib/kv';
import { supabase } from '@/lib/supabase';
import { useDirectoryStore } from '@/store/directory';
import { applySections } from '@/store/sections';

// Satıcı bilgileri, kargo ücreti ve bölümler sunucudaki app_settings tablosundan gelir.
const shopKey = 'turkopal.settings.shop';

export type ShopInfo = {
  company: string;
  address: string;
  phone: string;
  email: string;
  kep: string;
  taxOffice: string;
  taxNumber: string;
  mersis: string;
  returnAddress: string;
  carrier: string;
  shippingFee: number;
  freeOver: number | null;
};

export const emptyShopInfo: ShopInfo = {
  company: '',
  address: '',
  phone: '',
  email: '',
  kep: '',
  taxOffice: '',
  taxNumber: '',
  mersis: '',
  returnAddress: '',
  carrier: '',
  shippingFee: 0,
  freeOver: null,
};

function readShop(value: unknown): ShopInfo {
  const row = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const text = (key: keyof ShopInfo) => (typeof row[key] === 'string' ? (row[key] as string) : '');
  return {
    company: text('company'),
    address: text('address'),
    phone: text('phone'),
    email: text('email'),
    kep: text('kep'),
    taxOffice: text('taxOffice'),
    taxNumber: text('taxNumber'),
    mersis: text('mersis'),
    returnAddress: text('returnAddress'),
    carrier: text('carrier'),
    shippingFee: typeof row.shippingFee === 'number' && row.shippingFee > 0 ? row.shippingFee : 0,
    freeOver: typeof row.freeOver === 'number' ? row.freeOver : null,
  };
}

function cachedShop() {
  try {
    return readShop(JSON.parse(kv.get(shopKey) ?? 'null'));
  } catch {
    return emptyShopInfo;
  }
}

type SettingsState = {
  shop: ShopInfo;
  refresh: () => Promise<void>;
  saveShop: (shop: ShopInfo) => Promise<string | null>;
  saveHighlight: (highlight: LiveHighlight) => Promise<string | null>;
};

export const useSettingsStore = create<SettingsState>((set) => ({
  shop: cachedShop(),
  refresh: async () => {
    if (!supabase) {
      return;
    }
    const { data, error } = await supabase.from('app_settings').select('key, value');
    if (error || !Array.isArray(data)) {
      return;
    }
    const values = new Map(data.map((row) => [row.key as string, row.value as unknown]));
    const shop = readShop(values.get('shop'));
    kv.set(shopKey, JSON.stringify(shop));
    set({ shop });
    applySections(values.get('sections'));
    const highlight = values.get('live_lot') as LiveHighlight | undefined;
    useDirectoryStore.getState().setHighlight(highlight?.name ? highlight : null);
  },
  saveShop: async (shop) => {
    const { message } = await adminCall('admin_save_setting', { p_key: 'shop', p_value: shop });
    if (!message) {
      kv.set(shopKey, JSON.stringify(shop));
      set({ shop });
    }
    return message;
  },
  saveHighlight: async (highlight) => {
    const { message } = await adminCall('admin_save_setting', { p_key: 'live_lot', p_value: highlight });
    if (!message) {
      useDirectoryStore.getState().setHighlight(highlight.name ? highlight : null);
    }
    return message;
  },
}));

export function shippingFor(subtotal: number, shop: ShopInfo) {
  if (subtotal <= 0 || (shop.freeOver != null && subtotal >= shop.freeOver)) {
    return 0;
  }
  return shop.shippingFee;
}
