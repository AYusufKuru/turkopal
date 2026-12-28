import { create } from 'zustand';

import {
  auctionEntries,
  banners,
  categories,
  shopEntries,
  type BannerSlide,
  type HomeCategory,
  type HomeEntry,
} from '@/data/home';
import {
  chipIcons,
  designSeed,
  ionIcons,
  stoneChipSeed,
  type ChipIcon,
  type DesignSeed,
  type IonIcon,
} from '@/data/sections';
import { adminCall } from '@/lib/adminCall';
import { kv } from '@/lib/kv';

const storageKey = 'turkopal.admin.sections';

export type SectionGroup = 'banners' | 'shop' | 'auction' | 'stones' | 'designs';

type EntryPatch = { title: string; subtitle: string; icon: string };
type BannerPatch = { title: string; subtitle: string };
type StonePatch = { name: string; icon: string };
type DesignPatch = { name: string; icon: string; chip: string };

type FileShape = {
  order: Partial<Record<SectionGroup, string[]>>;
  banners: Record<string, BannerPatch>;
  shop: Record<string, EntryPatch>;
  auction: Record<string, EntryPatch>;
  stones: Record<string, StonePatch>;
  designs: Record<string, DesignPatch>;
};

export type StoneSection = HomeCategory & { icon: ChipIcon };
export type DesignSection = DesignSeed;

type SectionsState = {
  revision: number;
  banners: BannerSlide[];
  shop: HomeEntry[];
  auction: HomeEntry[];
  stones: StoneSection[];
  designs: DesignSection[];
  saveBanner: (id: string, fields: BannerPatch) => Promise<string | null>;
  saveCard: (group: 'shop' | 'auction', id: string, fields: EntryPatch) => Promise<string | null>;
  saveStone: (id: string, fields: StonePatch) => Promise<string | null>;
  saveDesign: (id: string, fields: DesignPatch) => Promise<string | null>;
  move: (group: SectionGroup, id: string, direction: -1 | 1) => Promise<string | null>;
};

function emptyFile(): FileShape {
  return { order: {}, banners: {}, shop: {}, auction: {}, stones: {}, designs: {} };
}

function shapeOf(value: unknown): FileShape {
  const parsed = (value && typeof value === 'object' ? value : {}) as Partial<FileShape>;
  return {
    order: parsed.order ?? {},
    banners: parsed.banners ?? {},
    shop: parsed.shop ?? {},
    auction: parsed.auction ?? {},
    stones: parsed.stones ?? {},
    designs: parsed.designs ?? {},
  };
}

function readFile(): FileShape {
  try {
    return shapeOf(JSON.parse(kv.get(storageKey) ?? 'null'));
  } catch {
    return emptyFile();
  }
}

function writeFile(file: FileShape) {
  kv.set(storageKey, JSON.stringify(file));
}

function listed<T extends string>(choices: readonly T[], value: string | undefined, fallback: T): T {
  if (value && (choices as readonly string[]).includes(value)) {
    return value as T;
  }
  return fallback;
}

function arrange<T extends { id: string }>(seed: T[], order: string[] | undefined) {
  const byId = new Map(seed.map((item) => [item.id, item]));
  const ids: string[] = [];
  for (const id of order ?? []) {
    if (byId.has(id) && !ids.includes(id)) {
      ids.push(id);
    }
  }
  for (const item of seed) {
    if (!ids.includes(item.id)) {
      ids.push(item.id);
    }
  }
  return ids.map((id) => byId.get(id)!);
}

function clean(value: string) {
  return value.replace(/^\s+|\s+$/g, '');
}

function tooShort(value: string) {
  return clean(value).length < 2;
}

function resolve(file: FileShape) {
  const bannerItems = banners.map((item) => {
    const patch = file.banners[item.id];
    return patch ? { ...item, title: patch.title, subtitle: patch.subtitle } : item;
  });
  const shopItems = shopEntries.map((item) => {
    const patch = file.shop[item.id];
    if (!patch) {
      return item;
    }
    return {
      ...item,
      title: patch.title,
      subtitle: patch.subtitle,
      icon: listed(ionIcons, patch.icon, item.icon as IonIcon),
    };
  });
  const auctionItems = auctionEntries.map((item) => {
    const patch = file.auction[item.id];
    if (!patch) {
      return item;
    }
    return {
      ...item,
      title: patch.title,
      subtitle: patch.subtitle,
      icon: listed(ionIcons, patch.icon, item.icon as IonIcon),
    };
  });
  const stoneItems = categories.map((item) => {
    const patch = file.stones[item.id];
    const fallback = stoneChipSeed[item.id] ?? 'diamond-stone';
    return {
      ...item,
      name: patch?.name ?? item.name,
      icon: listed(chipIcons, patch?.icon, fallback),
    };
  });
  const designItems = designSeed.map((item) => {
    const patch = file.designs[item.id];
    if (!patch) {
      return item;
    }
    return {
      ...item,
      name: patch.name,
      icon: listed(ionIcons, patch.icon, item.icon),
      chip: listed(chipIcons, patch.chip, item.chip),
    };
  });
  return {
    banners: arrange(bannerItems, file.order.banners),
    shop: arrange(shopItems, file.order.shop),
    auction: arrange(auctionItems, file.order.auction),
    stones: arrange(stoneItems, file.order.stones),
    designs: arrange(designItems, file.order.designs),
  };
}

function seedIds(group: SectionGroup) {
  if (group === 'banners') {
    return banners.map((item) => item.id);
  }
  if (group === 'shop') {
    return shopEntries.map((item) => item.id);
  }
  if (group === 'auction') {
    return auctionEntries.map((item) => item.id);
  }
  if (group === 'stones') {
    return categories.map((item) => item.id);
  }
  return designSeed.map((item) => item.id);
}

function show(file: FileShape) {
  writeFile(file);
  useSectionsStore.setState((state) => ({
    ...resolve(file),
    revision: state.revision + 1,
  }));
}

// Değişiklik önce sunucuya yazılır, böylece bütün üyeler aynı ana sayfayı görür.
async function commit(file: FileShape) {
  const { message } = await adminCall('admin_save_setting', { p_key: 'sections', p_value: file });
  if (!message) {
    show(file);
  }
  return message;
}

export function applySections(value: unknown) {
  const file = shapeOf(value);
  if (JSON.stringify(file) !== JSON.stringify(readFile())) {
    show(file);
  }
}

const initial = resolve(readFile());

export const useSectionsStore = create<SectionsState>(() => ({
  revision: 0,
  ...initial,
  saveBanner: async (id, fields) => {
    if (!banners.some((item) => item.id === id)) {
      return 'Kayıt bulunamadı.';
    }
    const title = clean(fields.title);
    const subtitle = clean(fields.subtitle);
    if (tooShort(title) || tooShort(subtitle)) {
      return 'Başlık ve alt yazı en az 2 karakter olmalı.';
    }
    const file = readFile();
    file.banners[id] = { title, subtitle };
    return commit(file);
  },
  saveCard: async (group, id, fields) => {
    const seed = group === 'shop' ? shopEntries : auctionEntries;
    const current = seed.find((item) => item.id === id);
    if (!current) {
      return 'Kayıt bulunamadı.';
    }
    const title = clean(fields.title);
    const subtitle = clean(fields.subtitle);
    if (tooShort(title) || tooShort(subtitle)) {
      return 'Başlık ve açıklama en az 2 karakter olmalı.';
    }
    const icon = listed(ionIcons, fields.icon, '' as IonIcon);
    if (!icon) {
      return 'Simge seç.';
    }
    const file = readFile();
    file[group][id] = { title, subtitle, icon };
    return commit(file);
  },
  saveStone: async (id, fields) => {
    const current = categories.find((item) => item.id === id);
    if (!current) {
      return 'Kategori bulunamadı.';
    }
    const name = clean(fields.name);
    if (tooShort(name)) {
      return 'Kategori adı en az 2 karakter olmalı.';
    }
    const icon = listed(chipIcons, fields.icon, '' as ChipIcon);
    if (!icon) {
      return 'Simge seç.';
    }
    const file = readFile();
    file.stones[id] = { name, icon };
    return commit(file);
  },
  saveDesign: async (id, fields) => {
    const current = designSeed.find((item) => item.id === id);
    if (!current) {
      return 'Kategori bulunamadı.';
    }
    const name = clean(fields.name);
    if (tooShort(name)) {
      return 'Kategori adı en az 2 karakter olmalı.';
    }
    const icon = listed(ionIcons, fields.icon, '' as IonIcon);
    const chip = listed(chipIcons, fields.chip, '' as ChipIcon);
    if (!icon || !chip) {
      return 'Simge seç.';
    }
    const file = readFile();
    file.designs[id] = { name, icon, chip };
    return commit(file);
  },
  move: async (group, id, direction) => {
    const file = readFile();
    const order = arrange(
      seedIds(group).map((item) => ({ id: item })),
      file.order[group],
    ).map((item) => item.id);
    const index = order.indexOf(id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= order.length) {
      return null;
    }
    const swapped = [...order];
    const [item] = swapped.splice(index, 1);
    swapped.splice(next, 0, item);
    file.order[group] = swapped;
    return commit(file);
  },
}));
