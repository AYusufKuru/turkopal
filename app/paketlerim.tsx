import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { packagePrice } from '@/data/packages';
import { formatPrice, getProduct, readStoneRef } from '@/data/products';
import { useDirectoryStore } from '@/store/directory';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

export default function SavedPackagesScreen() {
  const router = useRouter();
  const saved = useShopStore((state) => state.savedPackages);
  useDirectoryStore((state) => state.revision);
  const reorderPackage = useShopStore((state) => state.reorderPackage);
  const removeSavedPackage = useShopStore((state) => state.removeSavedPackage);

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Paketlerim</Text>
        <Text style={styles.lead}>Kaydettiğin paketleri buradan aynı içerikle yeniden sipariş edebilirsin.</Text>
        <Pressable
          style={[styles.primary, styles.create]}
          onPress={() => router.push('/paket-olustur')}
          accessibilityRole="button">
          <Text style={styles.primaryText}>Yeni paket oluştur</Text>
        </Pressable>
        {saved.length === 0 ? (
          <Text style={styles.empty}>Henüz kayıtlı paketin yok. Paket oluşturunca burada durur.</Text>
        ) : (
          saved.map((item) => {
            const price = packagePrice(item);
            return (
            <View key={item.id} style={styles.card}>
              <View style={styles.head}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.price}>{price == null ? 'Satışta değil' : formatPrice(price)}</Text>
              </View>
              <Text style={styles.meta}>
                {item.stoneIds.length} ürün · {item.boxLabel}
              </Text>
              <Text style={styles.stones}>{stoneSummary(item.stoneIds)}</Text>
              {item.note ? <Text style={styles.note}>Not: {item.note}</Text> : null}
              <View style={styles.actions}>
                <Pressable
                  style={[styles.primary, price == null && styles.off]}
                  disabled={price == null}
                  onPress={() => {
                    reorderPackage(item.id);
                    router.push('/sepet');
                  }}
                  accessibilityRole="button">
                  <Text style={styles.primaryText}>Tekrar sipariş ver</Text>
                </Pressable>
                <Pressable
                  style={styles.secondary}
                  onPress={() => removeSavedPackage(item.id)}
                  accessibilityRole="button">
                  <Text style={styles.secondaryText}>Sil</Text>
                </Pressable>
              </View>
            </View>
            );
          })
        )}
      </ScrollView>
    </OverlayFrame>
  );
}

function stoneSummary(ids: string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts]
    .map(([ref, qty]) => {
      const { productId, optionId } = readStoneRef(ref);
      const product = getProduct(productId);
      if (!product) {
        return null;
      }
      const option = optionId ? product.options?.find((item) => item.id === optionId) : undefined;
      const size = option ? ` ${option.size} · ${option.weight}` : '';
      return `${product.name}${size} × ${qty}`;
    })
    .filter((line) => line !== null)
    .join(', ');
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
  },
  lead: {
    marginTop: 6,
    marginBottom: 16,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 12,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  name: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  price: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.primary,
  },
  meta: {
    marginTop: 4,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
  },
  stones: {
    marginTop: 8,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  note: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  actions: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
  },
  primary: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.white,
  },
  secondary: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  create: {
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  off: {
    opacity: 0.4,
  },
});
