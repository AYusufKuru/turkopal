import { getProduct, readStoneRef, unitPrice } from '@/data/products';
import type { BagPackage } from '@/lib/account';

export type GiftBoxId = 'standart' | 'kurdele' | 'ahsap';

// Kutu fiyatları sunucudaki box_price işleviyle aynı kalmalı.
export const giftBoxes: { id: GiftBoxId; label: string; hint: string; price: number }[] = [
  { id: 'standart', label: 'Standart Kutu', hint: 'Kraft kutu', price: 0 },
  { id: 'kurdele', label: 'Kurdeleli Kutu', hint: 'Kırmızı kurdele', price: 29.9 },
  { id: 'ahsap', label: 'Ahşap Kutu', hint: 'Kapaklı kutu', price: 49.9 },
];

type PackageContent = Pick<BagPackage, 'name' | 'note' | 'boxLabel' | 'stoneIds'>;

export function boxIdOf(item: Pick<BagPackage, 'boxLabel'>) {
  return giftBoxes.find((box) => box.label === item.boxLabel)?.id ?? null;
}

// Güncel ürün fiyatlarıyla hesaplanır. İçindeki bir ürün satıştan kalkmışsa null döner.
export function packagePrice(item: Pick<BagPackage, 'boxLabel' | 'stoneIds'>) {
  const box = giftBoxes.find((row) => row.label === item.boxLabel);
  if (!box || item.stoneIds.length === 0) {
    return null;
  }
  let total = box.price;
  for (const ref of item.stoneIds) {
    const product = getProduct(readStoneRef(ref).productId);
    if (!product) {
      return null;
    }
    total += unitPrice(product);
  }
  return Math.round(total * 100) / 100;
}

export function packagePayload(item: PackageContent) {
  const counts = new Map<string, number>();
  for (const ref of item.stoneIds) {
    const id = readStoneRef(ref).productId;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return {
    name: item.name,
    note: item.note,
    box: boxIdOf(item),
    items: [...counts].map(([productId, qty]) => ({ productId, qty })),
  };
}
