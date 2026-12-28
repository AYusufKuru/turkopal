import { create } from 'zustand';

import { readSale, readShow, type LiveHighlight, type LiveHistory, type LiveShow } from '@/data/live';
import { kgFacts, products as seedProducts, type Collection, type Product } from '@/data/products';
import { adminCall } from '@/lib/adminCall';
import { registerCatalog } from '@/lib/catalogBridge';
import { catalogImage } from '@/lib/catalogImage';
import { kv } from '@/lib/kv';
import { supabase } from '@/lib/supabase';

// Son görülen ürünler cihazda durur ki uygulama internet beklemeden açılsın. Doğrusu hep sunucudadır.
const productsKey = 'turkopal.catalog.products';

export type ProductFields = {
  name: string;
  subtitle: string;
  description: string;
  price: number;
  unit: 'adet' | 'kg';
  minQty: string;
  stock: string;
  collection: Collection;
  category: string;
  imagePath?: string;
};
export type ShowFields = {
  name: string;
  about: string;
  opening: string;
  startsAt: number;
  imagePath?: string;
  productId?: string;
};
export type SaleFields = { name: string; price: string; soldAt: number; imagePath?: string };

type Named = { id: string; name: string };
type Row = Record<string, unknown>;

type DirectoryState = {
  revision: number;
  products: Product[];
  shows: LiveShow[];
  history: LiveHistory[];
  highlight: LiveHighlight | null;
  removed: { products: Named[]; shows: Named[]; history: Named[] };
  refreshProducts: () => Promise<boolean>;
  refreshLiveRecords: () => Promise<void>;
  setHighlight: (highlight: LiveHighlight | null) => void;
  saveProduct: (id: string | null, fields: ProductFields) => Promise<string | null>;
  setProductActive: (id: string, active: boolean) => Promise<string | null>;
  saveShow: (id: string | null, fields: ShowFields) => Promise<string | null>;
  saveSale: (id: string, fields: SaleFields) => Promise<string | null>;
  setLiveRecordActive: (kind: 'yayin' | 'satis', id: string, active: boolean) => Promise<string | null>;
};

function readCache(): Row[] | null {
  try {
    const rows = JSON.parse(kv.get(productsKey) ?? 'null') as unknown;
    return Array.isArray(rows) && rows.length > 0 ? (rows as Row[]) : null;
  } catch {
    return null;
  }
}

function readProduct(row: Row): Product {
  const id = String(row.id);
  const seed = seedProducts.find((item) => item.id === id);
  const kg = row.unit === 'kg';
  const minQty = Number(row.min_qty) || 1;
  return {
    id,
    name: String(row.name),
    subtitle: String(row.subtitle),
    description: String(row.description),
    price: Number(row.price),
    image: catalogImage(row.image_path, '', seed?.image),
    category: String(row.category || seed?.category || ''),
    collection: row.collection === 'tas' ? 'tas' : 'tasarim',
    unit: kg ? 'kg' : 'adet',
    minQty,
    stock: row.stock == null ? null : Number(row.stock),
    facts: kg ? kgFacts(minQty) : undefined,
  };
}

function split<T extends Named>(rows: Row[], read: (row: Row) => T) {
  const items: T[] = [];
  const removed: Named[] = [];
  for (const row of rows) {
    if (row.active === false) {
      removed.push({ id: String(row.id), name: String(row.name) });
    } else {
      items.push(read(row));
    }
  }
  return { items, removed };
}

function initialProducts() {
  const rows = readCache();
  return rows ? split(rows, readProduct) : { items: seedProducts, removed: [] };
}

const initial = initialProducts();
let shownProducts = '';
let shownRecords = '';

export const useDirectoryStore = create<DirectoryState>((set, get) => ({
  revision: 0,
  products: initial.items,
  shows: [],
  history: [],
  highlight: null,
  removed: { products: initial.removed, shows: [], history: [] },
  refreshProducts: async () => {
    if (!supabase) {
      return false;
    }
    const { data, error } = await supabase
      .from('products')
      .select('id, name, subtitle, description, price, unit, min_qty, stock, collection, category, image_path, active')
      .order('created_at')
      .order('id');
    if (error || !Array.isArray(data) || data.length === 0) {
      return false;
    }
    const text = JSON.stringify(data);
    if (text !== shownProducts) {
      shownProducts = text;
      kv.set(productsKey, text);
      const next = split(data, readProduct);
      set((state) => ({
        products: next.items,
        removed: { ...state.removed, products: next.removed },
        revision: state.revision + 1,
      }));
    }
    return true;
  },
  refreshLiveRecords: async () => {
    if (!supabase) {
      return;
    }
    const [shows, sales] = await Promise.all([
      supabase.from('live_shows').select('*').order('starts_at', { nullsFirst: false }).order('id'),
      supabase.from('live_sales').select('*').order('sold_at', { ascending: false }).limit(100),
    ]);
    if (shows.error || sales.error) {
      return;
    }
    const text = JSON.stringify([shows.data, sales.data]);
    if (text === shownRecords) {
      return;
    }
    shownRecords = text;
    const nextShows = split(shows.data as Row[], readShow);
    const nextSales = split(sales.data as Row[], readSale);
    set((state) => ({
      shows: nextShows.items,
      history: nextSales.items,
      removed: { ...state.removed, shows: nextShows.removed, history: nextSales.removed },
      revision: state.revision + 1,
    }));
  },
  setHighlight: (highlight) => set({ highlight }),
  saveProduct: async (id, fields) => {
    const { message } = await adminCall('admin_save_product', { p_id: id, p_fields: fields });
    if (!message) {
      await get().refreshProducts();
    }
    return message;
  },
  setProductActive: async (id, active) => {
    const { message } = await adminCall('admin_set_product_active', { p_id: id, p_active: active });
    if (!message) {
      await get().refreshProducts();
    }
    return message;
  },
  saveShow: async (id, fields) => {
    const { message } = await adminCall('admin_save_show', { p_id: id, p_fields: fields });
    if (!message) {
      await get().refreshLiveRecords();
    }
    return message;
  },
  saveSale: async (id, fields) => {
    const { message } = await adminCall('admin_save_sale', { p_id: id, p_fields: fields });
    if (!message) {
      await get().refreshLiveRecords();
    }
    return message;
  },
  setLiveRecordActive: async (kind, id, active) => {
    const { message } = await adminCall('admin_set_live_record_active', { p_kind: kind, p_id: id, p_active: active });
    if (!message) {
      await get().refreshLiveRecords();
    }
    return message;
  },
}));

registerCatalog({
  products: () => useDirectoryStore.getState().products,
  shows: () => useDirectoryStore.getState().shows,
  history: () => useDirectoryStore.getState().history,
});
