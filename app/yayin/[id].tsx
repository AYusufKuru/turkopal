import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { ShareButton } from '@/components/ShareButton';
import { formatBid } from '@/data/auctions';
import { formatWhen } from '@/lib/when';
import { useDirectoryStore } from '@/store/directory';
import { useLiveStore } from '@/store/live';
import { colors, fonts } from '@/theme/tokens';

export default function ShowScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const showId = Array.isArray(id) ? id[0] : id;
  const upcoming = useDirectoryStore((state) => state.shows.find((item) => item.id === showId && item.startsAt != null));
  const past = useDirectoryStore((state) => state.history.find((item) => item.id === showId));
  const reminded = useLiveStore((state) => (upcoming ? state.reminded.includes(upcoming.id) : false));
  const toggleReminder = useLiveStore((state) => state.toggleReminder);

  if (!upcoming && !past) {
    return (
      <OverlayFrame>
        <View style={styles.missing}>
          <Text style={styles.missingText}>Yayın bulunamadı.</Text>
        </View>
      </OverlayFrame>
    );
  }

  const item = upcoming ?? past!;
  const when = upcoming?.startsAt ?? past?.soldAt;

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.photo}>
          <Image source={item.image} style={styles.image} resizeMode="cover" />
        </View>
        <Text style={styles.kicker}>{upcoming ? 'Yaklaşan canlı mezat' : 'Canlı mezatta satıldı'}</Text>
        <Text style={styles.name}>{item.name}</Text>
        <ShareButton title={item.name} path={`/yayin/${item.id}`} link={{ screen: 'yayin', id: item.id }} />
        <View style={styles.whenRow}>
          <Ionicons name="calendar-outline" size={16} color={colors.muted} />
          <Text style={styles.when}>{when ? formatWhen(when) : ''}</Text>
        </View>
        {upcoming?.about ? <Text style={styles.about}>{upcoming.about}</Text> : null}
        <View style={styles.priceCard}>
          <Text style={styles.priceLabel}>{upcoming ? 'Açılış teklifi' : 'Satış tutarı'}</Text>
          <Text style={styles.price}>{formatBid(upcoming ? upcoming.opening : past!.price)}</Text>
        </View>
        {past && !upcoming ? <Text style={styles.closed}>Satıldı</Text> : null}
        {upcoming ? (
          <Pressable
            style={[styles.remind, reminded && styles.remindOn]}
            onPress={() => toggleReminder(upcoming.id, upcoming.name)}
            accessibilityRole="button">
            <Ionicons
              name={reminded ? 'notifications' : 'notifications-outline'}
              size={16}
              color={colors.primary}
            />
            <Text style={styles.remindText}>{reminded ? 'Hatırlatmayı kaldır' : 'Hatırlat'}</Text>
          </Pressable>
        ) : null}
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
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingText: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.muted,
  },
  photo: {
    height: 240,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  kicker: {
    marginTop: 14,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primary,
  },
  name: {
    marginTop: 4,
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.text,
  },
  whenRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  when: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  about: {
    marginTop: 12,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  priceCard: {
    marginTop: 16,
    borderRadius: 16,
    backgroundColor: '#FDE8EC',
    padding: 14,
  },
  priceLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primaryDark,
  },
  price: {
    marginTop: 2,
    fontFamily: fonts.bold,
    fontSize: 26,
    color: colors.primary,
  },
  closed: {
    marginTop: 14,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.primary,
  },
  remind: {
    marginTop: 18,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  remindOn: {
    backgroundColor: '#FDE8EC',
  },
  remindText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.primary,
  },
});
