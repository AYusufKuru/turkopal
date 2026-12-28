import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { formatBid, lotStateText } from '@/data/auctions';
import { useServerNow } from '@/lib/clock';
import { formatWhen } from '@/lib/when';
import { useAuctionStore, useLotFeed } from '@/store/auctions';
import { useBidStore } from '@/store/bids';
import { colors, fonts } from '@/theme/tokens';

export default function BidsScreen() {
  const router = useRouter();
  const all = useAuctionStore((state) => state.lots);
  const liveBids = useBidStore((state) => state.log);
  const now = useServerNow();
  const lots = all.filter((lot) => lot.myBid != null);
  useLotFeed();

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Tekliflerim</Text>
        {lots.length === 0 && liveBids.length === 0 ? (
          <Text style={styles.empty}>Henüz teklifin yok. Süreli veya canlı mezatta teklif verdiğinde burada durur.</Text>
        ) : null}
        {lots.map((lot) => (
          <Pressable
            key={lot.id}
            style={styles.row}
            onPress={() => router.push({ pathname: '/lot/[id]', params: { id: lot.id } })}
            accessibilityRole="button">
            <Image source={lot.image} style={styles.image} resizeMode="cover" />
            <View style={styles.info}>
              <Text style={styles.badge}>Süreli · {lotStateText(lot, now)}</Text>
              <Text style={styles.name} numberOfLines={2}>
                {lot.name}
              </Text>
              <Text style={styles.meta}>
                Lot #{lot.lotNo} · Teklifin {formatBid(lot.myBid ?? 0)}
              </Text>
              <Text style={styles.price}>Güncel {formatBid(lot.price)}</Text>
            </View>
          </Pressable>
        ))}
        {liveBids.map((entry) => (
          <Pressable
            key={entry.at}
            style={styles.row}
            onPress={() => router.push('/canli-mezat')}
            accessibilityRole="button">
            <View style={[styles.image, styles.liveIcon]}>
              <Ionicons name="radio" size={26} color={colors.primary} />
            </View>
            <View style={styles.info}>
              <Text style={styles.badge}>Canlı</Text>
              <Text style={styles.name} numberOfLines={2}>
                {entry.title || 'Canlı mezat ürünü'}
              </Text>
              <Text style={styles.meta}>{formatWhen(entry.at)}</Text>
              <Text style={styles.price}>Teklifin {formatBid(entry.amount)}</Text>
            </View>
          </Pressable>
        ))}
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
    paddingBottom: 28,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
    marginBottom: 16,
  },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 10,
    marginBottom: 10,
  },
  image: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  liveIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    justifyContent: 'center',
  },
  badge: {
    alignSelf: 'flex-start',
    marginBottom: 4,
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.primary,
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  meta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  price: {
    marginTop: 4,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.primary,
  },
});
