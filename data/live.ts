import type { ImageSourcePropType } from 'react-native';

import { catalogImage } from '@/lib/catalogImage';
import { catalogHistory, catalogShows } from '@/lib/catalogBridge';

// Tek canlı yayın odasının sunucudaki numarası.
export const liveRoomId = '042';

export type LiveChatMessage = {
  id: string;
  name: string;
  body: string;
  // Aynı kişinin mesajlarını gizlemek için takma kimlik.
  by: string;
};

export type LiveShow = {
  id: string;
  name: string;
  about: string;
  image: ImageSourcePropType;
  opening: number;
  startsAt: number | null;
};

export type LiveHistory = {
  id: string;
  name: string;
  image: ImageSourcePropType;
  price: number;
  soldAt: number;
};

// Yayındaki ürünün başlangıç fiyatı, açıklaması ve görseli
export type LiveItem = { opening: number; about: string; imagePath: string; imageKey: string };

export const noLiveItem: LiveItem = { opening: 0, about: '', imagePath: '', imageKey: '' };

export function liveItemImage(item: LiveItem) {
  return item.imagePath || item.imageKey ? catalogImage(item.imagePath, item.imageKey) : null;
}

// Yöneticinin öne çıkardığı sıradaki canlı ürün.
export type LiveHighlight = { name: string; lotNo: string; weight: string; origin: string };

type Row = Record<string, unknown>;

export function readShow(row: Row): LiveShow {
  const startsAt = typeof row.starts_at === 'string' ? Date.parse(row.starts_at) : NaN;
  return {
    id: String(row.id),
    name: String(row.name),
    about: typeof row.about === 'string' ? row.about : '',
    image: catalogImage(row.image_path, row.image_key),
    opening: Number(row.opening),
    startsAt: Number.isFinite(startsAt) ? startsAt : null,
  };
}

export function readSale(row: Row): LiveHistory {
  return {
    id: String(row.id),
    name: String(row.name),
    image: catalogImage(row.image_path, row.image_key),
    price: Number(row.price),
    soldAt: Date.parse(String(row.sold_at)),
  };
}

// Başlama saatinden 3 saat sonrasına kadar yayın listede kalır.
export function upcomingShows(shows: LiveShow[]) {
  return shows.filter((show) => show.startsAt != null && show.startsAt > Date.now() - 3 * 3600000);
}

export function getLiveShow(id: string) {
  return catalogShows().find((item) => item.id === id) ?? null;
}

export function getLiveHistory(id: string) {
  return catalogHistory().find((item) => item.id === id) ?? null;
}
