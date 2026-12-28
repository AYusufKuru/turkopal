import type { ImageSourcePropType } from 'react-native';

import { catalogImage } from '@/lib/catalogImage';

export type AuctionPhase = 'live' | 'soon' | 'done';
export type AuctionCategory = 'ham' | 'bileklik' | 'koleksiyon' | 'nadir';
export type LotStatus = 'taslak' | 'acik' | 'satildi' | 'satilmadi' | 'iptal';

export type AuctionLot = {
  id: string;
  name: string;
  lotNo: string;
  weight: string;
  description: string;
  image: ImageSourcePropType;
  category: AuctionCategory;
  opening: number;
  price: number;
  minRaise: number;
  bidCount: number;
  startsAt: number;
  endsAt: number;
  status: LotStatus;
  // En yüksek teklif bu üyede mi, üyenin en yüksek teklifi ne kadar, kazandıysa siparişi hangisi.
  mine: boolean;
  myBid: number | null;
  orderId: string | null;
};

export type LotFinish = 'won' | 'sold' | 'unsold' | 'cancelled' | 'closing';

export const lotCategories: { id: AuctionCategory; label: string }[] = [
  { id: 'ham', label: 'Ham taş' },
  { id: 'bileklik', label: 'Bileklik' },
  { id: 'koleksiyon', label: 'Koleksiyon' },
  { id: 'nadir', label: 'Nadir taş' },
];

function count(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function readLot(value: unknown): AuctionLot | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.name !== 'string') {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    lotNo: String(row.lotNo ?? ''),
    weight: String(row.weight ?? ''),
    description: String(row.description ?? ''),
    image: catalogImage(row.imagePath, row.imageKey),
    category: lotCategories.find((item) => item.id === row.category)?.id ?? 'ham',
    opening: count(row.opening),
    price: count(row.price),
    minRaise: count(row.minRaise) || minManualRaise,
    bidCount: count(row.bidCount),
    startsAt: count(row.startsAt),
    endsAt: count(row.endsAt),
    status: row.status as LotStatus,
    mine: row.mine === true,
    myBid: row.myBid == null ? null : count(row.myBid),
    orderId: typeof row.orderId === 'string' ? row.orderId : null,
  };
}

export function lotPhase(lot: AuctionLot, now: number): AuctionPhase {
  if (lot.status !== 'acik' || now >= lot.endsAt) {
    return 'done';
  }
  return now < lot.startsAt ? 'soon' : 'live';
}

export function lotFinish(lot: AuctionLot, now: number): LotFinish | null {
  if (lotPhase(lot, now) !== 'done') {
    return null;
  }
  if (lot.status === 'satildi') {
    return lot.mine ? 'won' : 'sold';
  }
  if (lot.status === 'iptal') {
    return 'cancelled';
  }
  return lot.status === 'satilmadi' ? 'unsold' : 'closing';
}

const finishLabels: Record<LotFinish, string> = {
  won: 'Kazandın',
  sold: 'Satıldı',
  unsold: 'Satılmadı',
  cancelled: 'İptal edildi',
  closing: 'Sonuçlanıyor',
};

export function lotFinishLabel(finish: LotFinish) {
  return finishLabels[finish];
}

export function lotStateText(lot: AuctionLot, now: number) {
  const finish = lotFinish(lot, now);
  if (finish) {
    return lotFinishLabel(finish);
  }
  if (lotPhase(lot, now) === 'soon') {
    return 'Yakında başlıyor';
  }
  if (lot.mine) {
    return 'En yüksek teklif sende';
  }
  return lot.myBid != null ? 'Teklifin geçildi' : 'Devam ediyor';
}

export function lotPriceLabel(lot: AuctionLot, finish: LotFinish | null) {
  if (finish === 'won') {
    return 'Kazandığın teklif';
  }
  if (lot.bidCount === 0) {
    return 'Açılış';
  }
  return finish ? 'Son teklif' : 'Mevcut teklif';
}

export function formatBid(value: number) {
  return `₺${String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, '.')}`;
}

export const minManualRaise = 101;

export function raisePresets(minRaise = minManualRaise) {
  return minRaise <= 500 ? [500, 1000, 2500] : [minRaise, minRaise * 2, minRaise * 5];
}

export function lotCategoryLabel(category: AuctionCategory) {
  return lotCategories.find((item) => item.id === category)?.label ?? 'Lot';
}

export function lotSummary(lot: AuctionLot) {
  const rule = `Parça ağırlığı ${lot.weight}. İlk teklif en az ${formatBid(lot.opening)}, sonraki her teklif en az ${formatBid(lot.minRaise)} fazla olur.`;
  return lot.description ? `${lot.description}\n\n${rule}` : `${lotCategoryLabel(lot.category)} mezatı. ${rule}`;
}
