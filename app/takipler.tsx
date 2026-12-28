import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { formatBid, lotStateText } from '@/data/auctions';
import { useServerNow } from '@/lib/clock';
import { useAuctionStore, useLotFeed } from '@/store/auctions';
import { colors, fonts } from '@/theme/tokens';

export default function WatchedScreen() {
  const router = useRouter();
  const watched = useAuctionStore((state) => state.watched);
  const all = useAuctionStore((state) => state.lots);
  const now = useServerNow();
  const lots = all.filter((lot) => watched.includes(lot.id));
  useLotFeed();

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Takiplerim</Text>
        {lots.length === 0 ? (
          <Text style={styles.empty}>Henüz takip ettiğin lot yok. Süreli mezatta kalbe bas.</Text>
        ) : (
          lots.map((lot) => (
            <Pressable
              key={lot.id}
              style={styles.row}
              onPress={() => router.push({ pathname: '/lot/[id]', params: { id: lot.id } })}
              accessibilityRole="button">
              <Image source={lot.image} style={styles.image} resizeMode="cover" />
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={2}>
                  {lot.name}
                </Text>
                <Text style={styles.meta}>
                  Lot #{lot.lotNo} · {lotStateText(lot, now)}
                </Text>
                <Text style={styles.price}>{formatBid(lot.price)}</Text>
              </View>
            </Pressable>
          ))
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
  info: {
    flex: 1,
    justifyContent: 'center',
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
