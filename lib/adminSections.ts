import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

type IonName = ComponentProps<typeof Ionicons>['name'];

export type AdminSection =
  | 'siparisler'
  | 'urunler'
  | 'mezatlar'
  | 'canli'
  | 'diger'
  | 'uyeler'
  | 'talepler'
  | 'paketler'
  | 'sikayetler'
  | 'bolumler'
  | 'magaza';

type Entry = { id: AdminSection; label: string; lead: string; icon: IonName; iconActive: IonName };

// Alt menüde duran bölümler
export const adminTabs: Entry[] = [
  {
    id: 'siparisler',
    label: 'Siparişler',
    lead: 'Siparişi adım adım ilerlet. Her adımda müşteriye bildirim gider.',
    icon: 'cube-outline',
    iconActive: 'cube',
  },
  {
    id: 'urunler',
    label: 'Ürünler',
    lead: 'Mağazadaki ürünleri buradan ekler, düzeltir ve silersin.',
    icon: 'pricetags-outline',
    iconActive: 'pricetags',
  },
  {
    id: 'mezatlar',
    label: 'Mezatlar',
    lead: 'Süreli mezat: “Yeni mezat ekle”ye bas, başlangıç ve bitiş zamanını yaz, “Kaydet ve yayınla” de. Zamanı gelince kendiliğinden başlar ve biter.',
    icon: 'timer-outline',
    iconActive: 'timer',
  },
  {
    id: 'canli',
    label: 'Canlı',
    lead: 'Önce yayını hazırla, hazır olunca başlat.',
    icon: 'radio-outline',
    iconActive: 'radio',
  },
  { id: 'diger', label: 'Diğer', lead: '', icon: 'menu-outline', iconActive: 'menu' },
];

// "Diğer" altında duran bölümler
export const adminMore: Entry[] = [
  { id: 'uyeler', label: 'Üyeler', lead: 'Üyeleri görür, düzeltir ve engellersin.', icon: 'people-outline', iconActive: 'people' },
  {
    id: 'talepler',
    label: 'Tasarım talepleri',
    lead: 'Müşterilerin özel tasarım istekleri.',
    icon: 'color-palette-outline',
    iconActive: 'color-palette',
  },
  { id: 'paketler', label: 'Paketler', lead: 'Üyelerin hazırladığı paketler.', icon: 'gift-outline', iconActive: 'gift' },
  { id: 'sikayetler', label: 'Şikâyetler', lead: 'Canlı sohbetten gelen şikâyetler.', icon: 'flag-outline', iconActive: 'flag' },
  {
    id: 'bolumler',
    label: 'Bölümler',
    lead: 'Mağazadaki bölüm adlarını, açıklamalarını, simgelerini ve sırasını değiştirirsin.',
    icon: 'grid-outline',
    iconActive: 'grid',
  },
  {
    id: 'magaza',
    label: 'Mağaza bilgileri',
    lead: '',
    icon: 'storefront-outline',
    iconActive: 'storefront',
  },
];

const entries = [...adminTabs, ...adminMore];

export function adminEntry(id: AdminSection) {
  return entries.find((item) => item.id === id) ?? adminTabs[0];
}

export function readAdminSection(value: unknown): AdminSection | null {
  return entries.find((item) => item.id === value)?.id ?? null;
}
