import type { Ionicons } from '@expo/vector-icons';
import type { Href } from 'expo-router';
import type { ImageSourcePropType } from 'react-native';

type IconName = keyof typeof Ionicons.glyphMap;

export type BannerSlide = {
  id: string;
  title: string;
  subtitle: string;
  image: ImageSourcePropType;
  href: Href;
};

export type HomeEntry = {
  id: string;
  title: string;
  subtitle: string;
  image: ImageSourcePropType;
  href: Href;
  icon: IconName;
  auction?: boolean;
  live?: boolean;
};

export type HomeCategory = {
  id: string;
  name: string;
  image: ImageSourcePropType;
};

export const banners: BannerSlide[] = [
  {
    id: 'enerji',
    title: 'Doğanın Eşsiz\nEnerjisi Elinizde',
    subtitle: '%100 Doğal Taşlar, Özel Tasarımlar ve Heyecan Verici Mezatlar',
    image: require('../assets/images/hero-amethyst.jpg'),
    href: '/kategoriler',
  },
  {
    id: 'tasarim',
    title: 'TURKOPAL\nÖzel Tasarımlar',
    subtitle: 'Doğal taşların eşsiz enerjisiyle hazırlanan tasarım ürünler.',
    image: require('../assets/images/hero-bileklik.jpg'),
    href: '/ozel-tasarimlar',
  },
  {
    id: 'paket',
    title: 'Kendi Tasarımını\nOluştur',
    subtitle: 'Opal taştan üretilmesini istediğin ürünün görselini gönder.',
    image: require('../assets/images/hero-paket.jpg'),
    href: '/paket',
  },
];

export const shopEntries: HomeEntry[] = [
  {
    id: 'magaza',
    title: 'Doğal Taş Mağazası',
    subtitle: 'Ham opal kayası, kilogram ile',
    image: require('../assets/images/card-magaza.jpg'),
    href: '/magaza',
    icon: 'bag-handle-outline',
  },
  {
    id: 'paket',
    title: 'Kendi Tasarımını Oluştur',
    subtitle: 'Görselini yükle, renk ve adet seç, teklif al',
    image: require('../assets/images/card-paket.jpg'),
    href: '/paket',
    icon: 'cube-outline',
  },
  {
    id: 'ozel',
    title: 'TURKOPAL Özel Tasarımlar',
    subtitle: "Sadece TURKOPAL'e özel tasarım ürünler",
    image: require('../assets/images/card-ozel.jpg'),
    href: '/ozel-tasarimlar',
    icon: 'diamond-outline',
  },
];

export const auctionEntries: HomeEntry[] = [
  {
    id: 'canli',
    title: 'Canlı Mezat',
    subtitle: 'Canlı yayınla özel taşlara anlık teklif ver',
    image: require('../assets/images/card-canli.jpg'),
    href: '/canli-mezat',
    icon: 'play',
    auction: true,
    live: true,
  },
  {
    id: 'sureli',
    title: 'Süreli Mezat',
    subtitle: 'Geri sayımlı mezatlara katıl, en iyi teklifi ver',
    image: require('../assets/images/card-sureli.jpg'),
    href: '/sureli-mezat',
    icon: 'time-outline',
    auction: true,
  },
];

export const categories: HomeCategory[] = [
  { id: 'beyaz', name: 'Beyaz Opal', image: require('../assets/images/opal-beyaz.jpg') },
  { id: 'siyah', name: 'Siyah Opal', image: require('../assets/images/opal-siyah.jpg') },
  { id: 'ates', name: 'Ateş Opal', image: require('../assets/images/opal-ates.jpg') },
  { id: 'mavi', name: 'Mavi Opal', image: require('../assets/images/opal-mavi.jpg') },
];
