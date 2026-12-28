import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { ProductCard } from '@/components/ProductCard';
import { getProduct } from '@/data/products';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

export default function FavoritesScreen() {
  const favorites = useShopStore((state) => state.favorites);
  const items = favorites.map((id) => getProduct(id)).filter((item) => item !== undefined);

  return (
    <OverlayFrame>
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Favorilerim</Text>
      {items.length === 0 ? (
        <Text style={styles.empty}>Henüz favori ürünün yok.</Text>
      ) : (
        <View style={styles.grid}>
          {items.map((product) => (
            <View key={product.id} style={styles.cell}>
              <ProductCard product={product} />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
    </OverlayFrame>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
    marginBottom: 16,
  },
  empty: {
    marginTop: 24,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.muted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  cell: {
    width: '50%',
    padding: 6,
  },
});