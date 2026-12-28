import type { ComponentProps } from 'react';
import type { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { ImageSourcePropType } from 'react-native';

type IonName = ComponentProps<typeof Ionicons>['name'];
type MciName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const ionIcons = [
  'bag-handle-outline',
  'cube-outline',
  'diamond-outline',
  'play',
  'time-outline',
  'storefront-outline',
  'gift-outline',
  'sparkles-outline',
  'heart-outline',
  'star-outline',
  'prism-outline',
  'color-palette-outline',
  'flower-outline',
  'planet-outline',
  'leaf-outline',
  'sunny-outline',
  'ellipse-outline',
  'aperture-outline',
  'radio-button-off',
  'ellipsis-horizontal-circle-outline',
  'grid-outline',
  'radio-outline',
  'megaphone-outline',
  'flash-outline',
  'videocam-outline',
  'hammer-outline',
] as const satisfies readonly IonName[];

export const chipIcons = [
  'diamond-stone',
  'heart-outline',
  'white-balance-sunny',
  'circle',
  'leaf',
  'star-four-points',
  'circle-multiple-outline',
  'necklace',
  'circle-double',
  'ring',
  'dots-hexagon',
  'hexagon-outline',
  'flower-outline',
  'crystal-ball',
  'diamond-outline',
  'palette',
  'spa',
  'shimmer',
  'star-outline',
  'watch',
] as const satisfies readonly MciName[];

export type IonIcon = (typeof ionIcons)[number];
export type ChipIcon = (typeof chipIcons)[number];

export const stoneChipSeed: Record<string, ChipIcon> = {
  beyaz: 'diamond-stone',
  siyah: 'circle',
  ates: 'white-balance-sunny',
  mavi: 'star-four-points',
};

export type DesignSeed = {
  id: string;
  name: string;
  icon: IonIcon;
  chip: ChipIcon;
  image: ImageSourcePropType;
};

export const designSeed: DesignSeed[] = [
  {
    id: 'bileklik',
    name: 'Bileklik',
    icon: 'ellipse-outline',
    chip: 'circle-multiple-outline',
    image: require('../assets/images/urun-bileklik.jpg'),
  },
  {
    id: 'kolye',
    name: 'Kolye',
    icon: 'diamond-outline',
    chip: 'necklace',
    image: require('../assets/images/urun-kolye.jpg'),
  },
  {
    id: 'kupe',
    name: 'Küpe',
    icon: 'aperture-outline',
    chip: 'circle-double',
    image: require('../assets/images/urun-kupe.jpg'),
  },
  {
    id: 'yuzuk',
    name: 'Yüzük',
    icon: 'radio-button-off',
    chip: 'ring',
    image: require('../assets/images/urun-yuzuk.jpg'),
  },
  {
    id: 'tesbih',
    name: 'Tesbih',
    icon: 'ellipsis-horizontal-circle-outline',
    chip: 'dots-hexagon',
    image: require('../assets/images/urun-tesbih.jpg'),
  },
  {
    id: 'set',
    name: 'Set Ürünler',
    icon: 'grid-outline',
    chip: 'diamond-stone',
    image: require('../assets/images/urun-set.jpg'),
  },
];
