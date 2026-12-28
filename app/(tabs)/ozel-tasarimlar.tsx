import { useLocalSearchParams } from 'expo-router';

import { CatalogScreen } from '@/components/CatalogScreen';
import { useSectionsStore } from '@/store/sections';

const bracelet = require('../../assets/images/hero-bileklik.jpg');

export default function OzelTasarimlarScreen() {
  const params = useLocalSearchParams<{ kategori?: string }>();
  const kategori = Array.isArray(params.kategori) ? params.kategori[0] : params.kategori;
  const designs = useSectionsStore((state) => state.designs);

  return (
    <CatalogScreen
      initialCategory={kategori ?? null}
      title="Özel Tasarım Ürünler"
      bannerTitle={'Özel\nTasarımlar'}
      bannerSubtitle="Doğal taşların eşsiz enerjisiyle hazırlanan, TURKOPAL'e özel tasarım ürünler."
      bannerImage={bracelet}
      collection="tasarim"
      categories={designs.map((item) => ({ id: item.id, label: item.name, icon: item.chip }))}
    />
  );
}
