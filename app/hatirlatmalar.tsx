import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { formatWhen } from '@/lib/when';
import { useAuctionStore, useLotFeed } from '@/store/auctions';
import { useDirectoryStore } from '@/store/directory';
import { useLiveStore } from '@/store/live';
import { colors, fonts } from '@/theme/tokens';

export default function RemindersScreen() {
  const router = useRouter();
  const liveIds = useLiveStore((state) => state.reminded);
  const auctionIds = useAuctionStore((state) => state.reminded);
  const allShows = useDirectoryStore((state) => state.shows);
  const allLots = useAuctionStore((state) => state.lots);
  const shows = allShows.filter((show) => liveIds.includes(show.id));
  const lots = allLots.filter((lot) => auctionIds.includes(lot.id));
  useLotFeed();

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Hatırlatmalarım</Text>
        {shows.length === 0 && lots.length === 0 ? (
          <Text style={styles.empty}>Kurulu hatırlatman yok. Yaklaşan yayında veya süreli mezatta Hatırlat’a bas.</Text>
        ) : null}
        {shows.map((show) => (
          <Pressable
            key={show.id}
            style={styles.row}
            onPress={() => router.push({ pathname: '/yayin/[id]', params: { id: show.id } })}
            accessibilityRole="button">
            <Image source={show.image} style={styles.image} resizeMode="cover" />
            <View style={styles.info}>
              <Text style={styles.badge}>Canlı yayın</Text>
              <Text style={styles.name}>{show.name}</Text>
              <Text style={styles.meta}>{show.startsAt ? formatWhen(show.startsAt) : ''}</Text>
            </View>
          </Pressable>
        ))}
        {lots.map((lot) => (
          <Pressable
            key={lot.id}
            style={styles.row}
            onPress={() => router.push({ pathname: '/lot/[id]', params: { id: lot.id } })}
            accessibilityRole="button">
            <Image source={lot.image} style={styles.image} resizeMode="cover" />
            <View style={styles.info}>
              <Text style={styles.badge}>Süreli mezat</Text>
              <Text style={styles.name}>{lot.name}</Text>
              <Text style={styles.meta}>{formatWhen(lot.startsAt)}</Text>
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
  },
  info: {
    flex: 1,
    justifyContent: 'center',
  },
  badge: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.primary,
    marginBottom: 4,
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  meta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
});
