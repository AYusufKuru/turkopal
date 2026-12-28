import type { ImageSourcePropType } from 'react-native';

import { catalogProducts } from '@/lib/catalogBridge';

export type Collection = 'tasarim' | 'tas';

export type StoneOption = {
  id: string;
  label: string;
  size: string;
  weight: string;
  price: number;
};

export type StoneFact = {
  label: string;
  value: string;
};

export type Product = {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  image: ImageSourcePropType;
  category: string;
  collection: Collection;
  description: string;
  facts?: StoneFact[];
  options?: StoneOption[];
  unit?: 'adet' | 'kg';
  minQty?: number;
  // null: stok takibi yok, sınırsız satılır.
  stock?: number | null;
};

const kgPrice = 1000;

export const products: Product[] = [
  {
    id: 'ametist-bileklik',
    name: 'Ametist Enerji Bilekliği',
    subtitle: '%100 Doğal Taş • El Yapımı',
    price: 349.9,
    image: require('../assets/images/urun-bileklik.jpg'),
    category: 'bileklik',
    collection: 'tasarim',
    description:
      'El işçiliği ametist taşlarından hazırlanan bileklik. Gün içinde sakinlik ve denge arayanlar için tasarlandı.',
  },
  {
    id: 'opal-kolye',
    name: 'Opal Doğal Taş Kolye',
    subtitle: 'Doğal Opal • Özel Tasarım',
    price: 599.9,
    image: require('../assets/images/urun-kolye.jpg'),
    category: 'kolye',
    collection: 'tasarim',
    description:
      'Doğal opal taşlı kolye. Işığa göre renk değiştiren yüzeyiyle tek parça bir özel tasarım.',
  },
  {
    id: 'cakra-bileklik',
    name: 'Çakra Denge Bilekliği',
    subtitle: '7 Doğal Taş • El Yapımı',
    price: 399.9,
    image: require('../assets/images/urun-cakra.jpg'),
    category: 'bileklik',
    collection: 'tasarim',
    description:
      'Yedi doğal taşın bir araya geldiği çakra bilekliği. Lotus detayı el işçiliğiyle tamamlandı.',
  },
  {
    id: 'pembe-yuzuk',
    name: 'Pembe Kuvars Yüzük',
    subtitle: 'Doğal Taş • Ayarlanabilir',
    price: 449.9,
    image: require('../assets/images/urun-yuzuk.jpg'),
    category: 'yuzuk',
    collection: 'tasarim',
    description:
      'Pembe kuvars taşlı, ayarlanabilir yüzük. Çiçek motifli gümüş görünümlü çerçevesiyle tek parça.',
  },
  {
    id: 'opal-beyaz',
    name: 'Beyaz Opal',
    subtitle: 'Ham kaya • Kilogram',
    price: kgPrice,
    image: require('../assets/images/opal-beyaz.jpg'),
    category: 'beyaz',
    collection: 'tas',
    unit: 'kg',
    minQty: 10,
    description: 'İşlenmemiş beyaz opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.',
  },
  {
    id: 'opal-siyah',
    name: 'Siyah Opal',
    subtitle: 'Ham kaya • Kilogram',
    price: kgPrice,
    image: require('../assets/images/opal-siyah.jpg'),
    category: 'siyah',
    collection: 'tas',
    unit: 'kg',
    minQty: 10,
    description: 'İşlenmemiş siyah opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.',
  },
  {
    id: 'opal-ates',
    name: 'Ateş Opal',
    subtitle: 'Ham kaya • Kilogram',
    price: kgPrice,
    image: require('../assets/images/opal-ates.jpg'),
    category: 'ates',
    collection: 'tas',
    unit: 'kg',
    minQty: 10,
    description: 'İşlenmemiş ateş opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.',
  },
  {
    id: 'opal-mavi',
    name: 'Mavi Opal',
    subtitle: 'Ham kaya • Kilogram',
    price: kgPrice,
    image: require('../assets/images/opal-mavi.jpg'),
    category: 'mavi',
    collection: 'tas',
    unit: 'kg',
    minQty: 10,
    description: 'İşlenmemiş mavi opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.',
  },
];

export function kgFacts(minQty: number): StoneFact[] {
  return [
    { label: 'Biçim', value: 'Ham kaya' },
    { label: 'Satış', value: 'Kilogram' },
    { label: 'En az', value: `${minQty} kg` },
  ];
}

export function activeStoneOption(product: Product, optionId?: string) {
  if (!product.options?.length) {
    return undefined;
  }
  return product.options.find((item) => item.id === optionId) ?? product.options[0];
}

export function unitPrice(product: Product, optionId?: string) {
  return activeStoneOption(product, optionId)?.price ?? product.price;
}

export function isKgProduct(product: Product) {
  return product.unit === 'kg';
}

export function minOrderQty(product: Product) {
  return product.minQty ?? (isKgProduct(product) ? 10 : 1);
}

export function isSoldOut(product: Product) {
  return product.stock != null && product.stock < minOrderQty(product);
}

export function maxOrderQty(product: Product) {
  return Math.min(product.stock ?? 9999, 9999);
}

export function stoneRef(productId: string, optionId: string) {
  return `${productId}:${optionId}`;
}

export function readStoneRef(ref: string) {
  const split = ref.indexOf(':');
  if (split === -1) {
    return { productId: ref, optionId: undefined as string | undefined };
  }
  return { productId: ref.slice(0, split), optionId: ref.slice(split + 1) };
}

export function formatPrice(value: number) {
  const [whole, cents] = value.toFixed(2).split('.');
  return `₺${whole.replace(/\B(?=(\d{3})+$)/g, '.')},${cents}`;
}

export function listProducts() {
  return catalogProducts() ?? products;
}

export function getProduct(id: string) {
  return listProducts().find((item) => item.id === id);
}
