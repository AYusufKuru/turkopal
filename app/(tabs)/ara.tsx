import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ProductCard } from '@/components/ProductCard';
import { formatBid } from '@/data/auctions';
import { useAuctionStore } from '@/store/auctions';
import { useDirectoryStore } from '@/store/directory';
import { colors, fonts } from '@/theme/tokens';

export default function AraScreen() {
  const router = useRouter();
  const products = useDirectoryStore((state) => state.products);
  const auctionLots = useAuctionStore((state) => state.lots);
  const highlight = useDirectoryStore((state) => state.highlight);
  const [query, setQuery] = useState('');
  const needle = query.trim().toLocaleLowerCase('tr');
  const results = useMemo(() => {
    if (!needle) {
      return [];
    }
    return products.filter((item) =>
      `${item.name} ${item.subtitle} ${item.category}`.toLocaleLowerCase('tr').includes(needle),
    );
  }, [needle, products]);
  const lots = useMemo(() => {
    if (!needle) {
      return [];
    }
    return auctionLots.filter((item) =>
      `${item.name} ${item.lotNo} ${item.category}`.toLocaleLowerCase('tr').includes(needle),
    );
  }, [auctionLots, needle]);
  const liveMatch =
    highlight != null &&
    needle.length > 0 &&
    `${highlight.name} ${highlight.lotNo}`.toLocaleLowerCase('tr').includes(needle);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Ara</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Doğal taş, kategori veya ürün"
        placeholderTextColor={colors.muted}
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Ara"
      />
      {!needle ? (
        <Text style={styles.hint}>Bir taş, ürün veya lot adı yaz.</Text>
      ) : results.length === 0 && lots.length === 0 && !liveMatch ? (
        <Text style={styles.hint}>“{query.trim()}” için sonuç bulunamadı.</Text>
      ) : (
        <>
          {liveMatch && highlight ? (
            <Pressable style={styles.lot} onPress={() => router.push('/canli-mezat')} accessibilityRole="button">
              <Text style={styles.lotKicker}>Canlı mezat</Text>
              <Text style={styles.lotName}>{highlight.name}</Text>
              <Text style={styles.lotPrice}>Lot #{highlight.lotNo}</Text>
            </Pressable>
          ) : null}
          {lots.length > 0 ? <Text style={styles.section}>Mezatlar</Text> : null}
          {lots.map((lot) => (
            <Pressable
              key={lot.id}
              style={styles.lot}
              onPress={() => router.push({ pathname: '/lot/[id]', params: { id: lot.id } })}
              accessibilityRole="button">
              <Text style={styles.lotName}>{lot.name}</Text>
              <Text style={styles.lotPrice}>
                Lot #{lot.lotNo} · {formatBid(lot.price)}
              </Text>
            </Pressable>
          ))}
          {results.length > 0 ? <Text style={styles.section}>Mağaza</Text> : null}
          <View style={styles.grid}>
            {results.map((product) => (
              <View key={product.id} style={styles.cell}>
                <ProductCard product={product} />
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 28,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
    marginBottom: 14,
  },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  hint: {
    marginTop: 22,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  section: {
    marginTop: 18,
    marginBottom: 8,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  lot: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    marginBottom: 8,
  },
  lotKicker: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.primary,
    marginBottom: 2,
  },
  lotName: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  lotPrice: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  grid: {
    marginTop: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  cell: {
    width: '50%',
    padding: 6,
  },
});
