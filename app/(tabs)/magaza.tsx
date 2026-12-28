import { useLocalSearchParams } from 'expo-router';

import { CatalogScreen } from '@/components/CatalogScreen';
import { useSectionsStore } from '@/store/sections';

const amethyst = require('../../assets/images/hero-amethyst.jpg');

export default function MagazaScreen() {
  const params = useLocalSearchParams<{ kategori?: string }>();
  const kategori = Array.isArray(params.kategori) ? params.kategori[0] : params.kategori;
  const stones = useSectionsStore((state) => state.stones);

  return (
    <CatalogScreen
      initialCategory={kategori ?? null}
      title="Ham Opal"
      bannerTitle={'Doğal Taş\nMağazası'}
      bannerSubtitle="Yalnızca ham opal kayası. Satış kilogram ile, en az 10 kg."
      bannerImage={amethyst}
      collection="tas"
      categories={stones.map((item) => ({ id: item.id, label: item.name, icon: item.icon }))}
    />
  );
}
