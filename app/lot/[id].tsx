import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { LotBidForm } from '@/components/LotBidForm';
import { OverlayFrame } from '@/components/OverlayFrame';
import { ShareButton } from '@/components/ShareButton';
import {
  formatBid,
  lotCategoryLabel,
  lotFinish,
  lotFinishLabel,
  lotPhase,
  lotPriceLabel,
  lotSummary,
  type LotFinish,
} from '@/data/auctions';
import { splitTime, useServerNow } from '@/lib/clock';
import { formatWhen } from '@/lib/when';
import { pullLotBids, useAuctionStore, useLotFeed, type LotBid } from '@/store/auctions';
import { useAuthStore } from '@/store/auth';
import { colors, fonts } from '@/theme/tokens';

const finishNotes: Record<LotFinish, string> = {
  won: 'Bu mezatı sen kazandın. Siparişin açıldı.',
  sold: 'Bu lot satıldı.',
  unsold: 'Teklif gelmediği için satılmadı.',
  cancelled: 'Bu mezat iptal edildi, verilen teklifler geçersiz.',
  closing: 'Süre doldu, sonuç birkaç saniye içinde görünür.',
};

export default function LotScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lotId = Array.isArray(id) ? id[0] : id;
  const lot = useAuctionStore((state) => state.lots.find((item) => item.id === lotId));
  const load = useAuctionStore((state) => state.load);
  const watched = useAuctionStore((state) => (lotId ? state.watched.includes(lotId) : false));
  const reminded = useAuctionStore((state) => (lotId ? state.reminded.includes(lotId) : false));
  const toggleWatch = useAuctionStore((state) => state.toggleWatch);
  const toggleReminder = useAuctionStore((state) => state.toggleReminder);
  const isGuest = useAuthStore((state) => state.session?.isGuest === true);
  const logout = useAuthStore((state) => state.logout);
  const [bids, setBids] = useState<LotBid[]>([]);
  const now = useServerNow();
  useLotFeed();

  const bidKey = `${lot?.bidCount ?? 0}:${lot?.price ?? 0}`;
  useEffect(() => {
    if (!lotId) {
      return;
    }
    let cancel = false;
    void pullLotBids(lotId).then((rows) => {
      if (!cancel && rows) {
        setBids(rows);
      }
    });
    return () => {
      cancel = true;
    };
  }, [lotId, bidKey]);

  if (!lot) {
    return (
      <OverlayFrame>
        <View style={styles.missing}>
          {load === 'loading' ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={styles.missingText}>
              {load === 'failed' ? 'Mezat yüklenemedi. İnternetini kontrol et.' : 'Bu mezat artık yayında değil.'}
            </Text>
          )}
        </View>
      </OverlayFrame>
    );
  }

  const phase = lotPhase(lot, now);
  const finish = lotFinish(lot, now);

  return (
    <OverlayFrame>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.photo}>
          <Image source={lot.image} style={styles.image} resizeMode="cover" />
          <Pressable
            style={styles.heart}
            onPress={() => toggleWatch(lot.id)}
            accessibilityRole="button"
            accessibilityLabel={watched ? 'Takipten çıkar' : 'Takibe al'}>
            <Ionicons name={watched ? 'heart' : 'heart-outline'} size={20} color={colors.primary} />
          </Pressable>
        </View>
        <Text style={styles.kicker}>
          Lot #{lot.lotNo} · {lotCategoryLabel(lot.category)}
        </Text>
        <Text style={styles.name}>{lot.name}</Text>
        <Text style={styles.summary}>{lotSummary(lot)}</Text>
        <ShareButton title={lot.name} path={`/lot/${lot.id}`} link={{ screen: 'lot', id: lot.id }} />

        {finish ? (
          <View>
            <Text style={[styles.closed, finish === 'won' && styles.won]}>{lotFinishLabel(finish)}</Text>
            <Text style={styles.finishNote}>{finishNotes[finish]}</Text>
            {lot.orderId ? (
              <Pressable
                style={styles.confirm}
                onPress={() => router.push({ pathname: '/siparis/[id]', params: { id: lot.orderId! } })}
                accessibilityRole="button">
                <Text style={styles.confirmText}>Siparişi gör</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View>
            <Text style={styles.timerLabel}>
              {phase === 'soon' ? `Başlangıç: ${formatWhen(lot.startsAt)}` : `Bitiş: ${formatWhen(lot.endsAt)}`}
            </Text>
            <View style={styles.timer}>
              {splitTime(phase === 'soon' ? lot.startsAt - now : lot.endsAt - now).map((part) => (
                <View key={part.label} style={styles.timeBox}>
                  <Text style={styles.timeValue}>{part.value}</Text>
                  <Text style={styles.timeLabel}>{part.label}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.finishNote}>Son 2 dakikada gelen teklif süreyi 2 dakikaya uzatır.</Text>
          </View>
        )}

        <View style={styles.priceCard}>
          <Text style={styles.priceLabel}>{lotPriceLabel(lot, finish)}</Text>
          <Text style={styles.price}>{formatBid(lot.price)}</Text>
          {lot.myBid != null && !lot.mine ? (
            <Text style={styles.priceLabel}>
              Senin en yüksek teklifin {formatBid(lot.myBid)}
              {finish ? '' : '. Teklifin geçildi.'}
            </Text>
          ) : null}
        </View>

        {phase === 'live' && isGuest ? (
          <View style={styles.guestBox}>
            <Text style={styles.guestText}>Misafir olarak teklif veremezsin.</Text>
            <Pressable style={styles.confirm} onPress={logout} accessibilityRole="button" accessibilityLabel="Teklif vermek için giriş yap">
              <Text style={styles.confirmText}>Giriş yap</Text>
            </Pressable>
          </View>
        ) : null}

        {phase === 'live' && !isGuest ? (
          <View>
            {lot.mine ? null : <Text style={styles.section}>Artış</Text>}
            <LotBidForm lot={lot} />
          </View>
        ) : null}

        {bids.length > 0 ? (
          <View>
            <Text style={styles.section}>Teklifler ({lot.bidCount})</Text>
            {bids.map((entry) => (
              <View key={entry.amount} style={styles.historyRow}>
                <View>
                  <Text style={styles.historyName}>{entry.mine ? 'Sen' : entry.name}</Text>
                  <Text style={styles.historyWhen}>{formatWhen(entry.at)}</Text>
                </View>
                <Text style={styles.historyAmount}>{formatBid(entry.amount)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {phase === 'soon' ? (
          <Pressable
            style={[styles.remind, reminded && styles.remindOn]}
            onPress={() => toggleReminder(lot.id)}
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
      </KeyboardAvoidingView>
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
  heart: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    marginTop: 14,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
  },
  name: {
    marginTop: 4,
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.text,
  },
  summary: {
    marginTop: 8,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
  },
  closed: {
    marginTop: 14,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.muted,
  },
  won: {
    color: colors.primary,
  },
  finishNote: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  timerLabel: {
    marginTop: 14,
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  timer: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 8,
  },
  timeBox: {
    minWidth: 64,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    paddingVertical: 8,
  },
  timeValue: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  timeLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.muted,
  },
  priceCard: {
    marginTop: 14,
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
  section: {
    marginTop: 18,
    marginBottom: 8,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  guestBox: {
    marginTop: 16,
  },
  guestText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
    textAlign: 'center',
  },
  confirm: {
    marginTop: 14,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  confirmText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.white,
  },
  remind: {
    marginTop: 16,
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
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  historyName: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  historyWhen: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  historyAmount: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
});
