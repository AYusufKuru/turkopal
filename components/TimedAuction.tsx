import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  BackHandler,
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
import {
  formatBid,
  lotFinish,
  lotFinishLabel,
  lotPhase,
  lotPriceLabel,
  type AuctionCategory,
  type AuctionLot,
  type AuctionPhase,
  type LotFinish,
} from '@/data/auctions';
import { splitTime, useServerNow } from '@/lib/clock';
import { useAuctionStore, useLotFeed } from '@/store/auctions';
import { useAuthStore } from '@/store/auth';
import { colors, fonts } from '@/theme/tokens';

type FilterId = 'all' | AuctionCategory;
type MciName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const banner = require('../assets/images/card-sureli.jpg');

const filters: { id: FilterId; label: string; icon: MciName }[] = [
  { id: 'all', label: 'Tüm Mezatlar', icon: 'view-grid-outline' },
  { id: 'ham', label: 'Ham Taşlar', icon: 'diamond-stone' },
  { id: 'bileklik', label: 'Bileklik', icon: 'circle-outline' },
  { id: 'koleksiyon', label: 'Koleksiyon', icon: 'flower-outline' },
  { id: 'nadir', label: 'Nadir Taşlar', icon: 'tag-outline' },
];

const phases: { id: AuctionPhase; label: string; counted: boolean }[] = [
  { id: 'live', label: 'Devam Edenler', counted: true },
  { id: 'soon', label: 'Yakında Başlayacak', counted: true },
  { id: 'done', label: 'Tamamlananlar', counted: false },
];

export function TimedAuction() {
  const router = useRouter();
  const auctionLots = useAuctionStore((state) => state.lots);
  const load = useAuctionStore((state) => state.load);
  const refreshLots = useAuctionStore((state) => state.refreshLots);
  const watched = useAuctionStore((state) => state.watched);
  const reminded = useAuctionStore((state) => state.reminded);
  const toggleWatch = useAuctionStore((state) => state.toggleWatch);
  const toggleReminder = useAuctionStore((state) => state.toggleReminder);
  const isGuest = useAuthStore((state) => state.session?.isGuest === true);
  const logout = useAuthStore((state) => state.logout);

  const now = useServerNow();
  const [filter, setFilter] = useState<FilterId>('all');
  const [phase, setPhase] = useState<AuctionPhase>('live');
  const [biddingId, setBiddingId] = useState<string | null>(null);
  useLotFeed();

  const visible = auctionLots.filter((lot) => filter === 'all' || lot.category === filter);
  const lots = visible.filter((lot) => lotPhase(lot, now) === phase);
  if (phase === 'done') {
    lots.sort((a, b) => b.endsAt - a.endsAt);
  }
  const doneGroups: { title: string; hint: string | null; finishes: LotFinish[] }[] = [
    {
      title: 'Kazandığın mezatlar',
      hint: isGuest ? null : 'Henüz kazandığın mezat yok. Süre bitince en yüksek teklif sendeyse burada görünür.',
      finishes: ['won'],
    },
    { title: 'Sonuçlananlar', hint: null, finishes: ['closing', 'sold'] },
    { title: 'Satılmayanlar', hint: null, finishes: ['unsold', 'cancelled'] },
  ];
  const found = auctionLots.find((lot) => lot.id === biddingId);
  const bidding = found && lotPhase(found, now) === 'live' ? found : null;

  useEffect(() => {
    if (!biddingId) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setBiddingId(null);
      return true;
    });
    return () => subscription.remove();
  }, [biddingId]);

  const card = (lot: AuctionLot) => (
    <LotCard
      key={lot.id}
      lot={lot}
      now={now}
      watched={watched.includes(lot.id)}
      reminded={reminded.includes(lot.id)}
      onWatch={() => toggleWatch(lot.id)}
      onBid={() => setBiddingId(lot.id)}
      onLogin={logout}
      canBid={!isGuest}
      onRemind={() => toggleReminder(lot.id)}
      onOpen={() => router.push({ pathname: '/lot/[id]', params: { id: lot.id } })}
    />
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.banner}>
          <Image source={banner} style={styles.bannerImage} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(92,10,20,0.98)', 'rgba(92,10,20,0.88)', 'rgba(92,10,20,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.bannerShade}
          />
          <View style={styles.bannerCopy}>
            <View style={styles.bannerTitleRow}>
              <MaterialCommunityIcons name="gavel" size={22} color={colors.white} />
              <Text style={styles.bannerTitle}>Süreli Mezat</Text>
            </View>
            <Text style={styles.bannerSubtitle}>
              Belirli bir süre boyunca teklif ver, beğendiğin doğal taşlara sahip ol!
            </Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {filters.map((item) => {
            const selected = filter === item.id;
            return (
              <Pressable
                key={item.id}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => setFilter(selected && item.id !== 'all' ? 'all' : item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}>
                <MaterialCommunityIcons
                  name={item.icon}
                  size={16}
                  color={selected ? colors.primary : colors.text}
                />
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.tabs}>
          {phases.map((item) => {
            const selected = phase === item.id;
            const count = visible.filter((lot) => lotPhase(lot, now) === item.id).length;
            return (
              <Pressable
                key={item.id}
                style={[styles.tab, selected && styles.tabSelected]}
                onPress={() => setPhase(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}>
                <Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>
                  {item.label}
                  {item.counted ? ` (${count})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {load === 'failed' ? (
          <View style={styles.failed}>
            <Text style={styles.empty}>Mezatlar yüklenemedi. İnternetini kontrol et.</Text>
            <Pressable style={styles.retry} onPress={() => void refreshLots()} accessibilityRole="button">
              <Text style={styles.retryText}>Tekrar dene</Text>
            </Pressable>
          </View>
        ) : load === 'loading' ? (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        ) : phase === 'done' ? (
          <View style={styles.list}>
            {doneGroups.map((group) => {
              const rows = lots.filter((lot) => group.finishes.includes(lotFinish(lot, now) ?? 'closing'));
              if (rows.length === 0 && !group.hint) {
                return null;
              }
              return (
                <View key={group.title} style={styles.group}>
                  <Text style={styles.groupTitle}>{group.title}</Text>
                  {rows.length === 0 ? <Text style={styles.groupHint}>{group.hint}</Text> : null}
                  {rows.map(card)}
                </View>
              );
            })}
            {lots.length === 0 && isGuest ? <Text style={styles.empty}>Henüz sonuçlanan mezat yok.</Text> : null}
          </View>
        ) : lots.length === 0 ? (
          <Text style={styles.empty}>
            {filter !== 'all'
              ? 'Bu filtrede mezat yok.'
              : phase === 'live'
                ? 'Şu an açık mezat yok. Yeni mezatlar burada görünecek.'
                : 'Yakında başlayacak mezat yok.'}
          </Text>
        ) : (
          <View style={styles.list}>{lots.map(card)}</View>
        )}
      </ScrollView>

      {bidding ? (
        <View style={styles.overlay}>
          <Pressable
            style={styles.backdrop}
            onPress={() => setBiddingId(null)}
            accessibilityRole="button"
            accessibilityLabel="Teklifi kapat"
          />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.sheet}>
              <Text style={styles.sheetKicker}>Lot #{bidding.lotNo}</Text>
              <Text style={styles.sheetTitle}>{bidding.name}</Text>
              <Text style={styles.sheetMeta}>
                {lotPriceLabel(bidding, null)} {formatBid(bidding.price)}
              </Text>
              <LotBidForm key={bidding.id} lot={bidding} onDone={() => setBiddingId(null)} />
            </View>
          </KeyboardAvoidingView>
        </View>
      ) : null}
    </View>
  );
}

function LotCard({
  lot,
  now,
  watched,
  reminded,
  onWatch,
  onBid,
  onLogin,
  canBid,
  onRemind,
  onOpen,
}: {
  lot: AuctionLot;
  now: number;
  watched: boolean;
  reminded: boolean;
  onWatch: () => void;
  onBid: () => void;
  onLogin: () => void;
  canBid: boolean;
  onRemind: () => void;
  onOpen: () => void;
}) {
  const phase = lotPhase(lot, now);
  const result = lotFinish(lot, now);

  return (
    <View style={styles.card}>
      <View style={styles.photoWrap}>
        <Image source={lot.image} style={styles.photo} resizeMode="cover" />
        <Pressable
          style={styles.heart}
          onPress={onWatch}
          accessibilityRole="button"
          accessibilityLabel={watched ? 'Takipten çıkar' : 'Takibe al'}>
          <Ionicons name={watched ? 'heart' : 'heart-outline'} size={16} color={colors.primary} />
        </Pressable>
      </View>
      <Pressable
        style={styles.cardBody}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${lot.name} detayı`}>
        <Text style={styles.lotName} numberOfLines={2}>
          {lot.name}
        </Text>
        <Text style={styles.lotMeta}>
          Lot #{lot.lotNo}  ·  Ağırlık: {lot.weight}
        </Text>
        {result ? (
          <Text style={[styles.closed, result === 'won' && styles.won]}>{lotFinishLabel(result)}</Text>
        ) : (
          <View>
            {phase === 'soon' ? <Text style={styles.soonLabel}>Başlamasına</Text> : null}
            <Countdown remaining={phase === 'soon' ? lot.startsAt - now : lot.endsAt - now} />
          </View>
        )}
        {phase === 'live' && lot.mine ? <Text style={styles.lead}>En yüksek teklif sende</Text> : null}
        {phase === 'live' && !lot.mine && lot.myBid != null ? <Text style={styles.passed}>Teklifin geçildi</Text> : null}
      </Pressable>
      <View style={styles.cardSide}>
        <Text style={styles.priceLabel}>{lotPriceLabel(lot, result)}</Text>
        <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit>
          {formatBid(lot.price)}
        </Text>
        <Text style={styles.count}>{lot.bidCount > 0 ? `${lot.bidCount} teklif` : 'Teklif yok'}</Text>
        {phase === 'live' && !lot.mine ? (
          canBid ? (
            <Pressable style={styles.bid} onPress={onBid} accessibilityRole="button" accessibilityLabel={`${lot.name} için teklif ver`}>
              <MaterialCommunityIcons name="gavel" size={13} color={colors.white} />
              <Text style={styles.bidText}>Teklif Ver</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.guestBid} onPress={onLogin} accessibilityRole="button" accessibilityLabel="Teklif vermek için giriş yap">
              <Text style={styles.guestBidText}>Giriş yap</Text>
            </Pressable>
          )
        ) : null}
        {phase === 'soon' ? (
          <Pressable
            style={[styles.remind, reminded && styles.remindOn]}
            onPress={onRemind}
            accessibilityRole="button"
            accessibilityLabel={reminded ? 'Hatırlatmayı kaldır' : 'Hatırlat'}>
            <Ionicons
              name={reminded ? 'notifications' : 'notifications-outline'}
              size={13}
              color={colors.primary}
            />
            <Text style={styles.remindText}>{reminded ? 'Kuruldu' : 'Hatırlat'}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Countdown({ remaining }: { remaining: number }) {
  return (
    <View style={styles.timer}>
      {splitTime(remaining).map((part) => (
        <View key={part.label} style={styles.timeBox}>
          <Text style={styles.timeValue}>{part.value}</Text>
          <Text style={styles.timeLabel}>{part.label}</Text>
        </View>
      ))}
    </View>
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
  banner: {
    height: 148,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#5A0C16',
  },
  bannerImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '52%',
    height: '100%',
  },
  bannerShade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: '72%',
  },
  bannerCopy: {
    flex: 1,
    width: '68%',
    paddingHorizontal: 16,
    paddingVertical: 18,
    justifyContent: 'center',
  },
  bannerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerTitle: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.white,
  },
  bannerSubtitle: {
    marginTop: 8,
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.92)',
  },
  chips: {
    gap: 8,
    paddingTop: 14,
    paddingBottom: 4,
  },
  chip: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFF4F5',
  },
  chipLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.text,
  },
  chipLabelSelected: {
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  tabs: {
    marginTop: 12,
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabSelected: {
    borderBottomColor: colors.primary,
  },
  tabLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    color: colors.muted,
  },
  tabLabelSelected: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  list: {
    marginTop: 12,
    gap: 10,
  },
  empty: {
    marginTop: 28,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  card: {
    flexDirection: 'row',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  photoWrap: {
    width: 74,
    height: 74,
    borderRadius: 12,
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  heart: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
  },
  lotName: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.text,
  },
  lotMeta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.muted,
  },
  soonLabel: {
    marginTop: 6,
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.primary,
  },
  group: {
    gap: 10,
  },
  groupTitle: {
    marginTop: 4,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  groupHint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  closed: {
    marginTop: 10,
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.muted,
  },
  won: {
    color: colors.primary,
  },
  timer: {
    marginTop: 6,
    flexDirection: 'row',
    gap: 4,
  },
  timeBox: {
    flex: 1,
    maxWidth: 48,
    paddingHorizontal: 1,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#F8F4F3',
    alignItems: 'center',
  },
  timeValue: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.text,
  },
  timeLabel: {
    fontFamily: fonts.regular,
    fontSize: 9,
    color: colors.muted,
  },
  cardSide: {
    width: 92,
    alignItems: 'flex-end',
  },
  priceLabel: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.muted,
  },
  price: {
    marginTop: 2,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.primary,
  },
  bid: {
    marginTop: 8,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 15,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bidText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.white,
  },
  guestBid: {
    marginTop: 8,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestBidText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.primary,
  },
  remind: {
    marginTop: 8,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  remindOn: {
    backgroundColor: '#FFF4F5',
  },
  remindText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.primary,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20,10,12,0.45)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 18,
    paddingBottom: 28,
    paddingHorizontal: 20,
  },
  sheetKicker: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.primary,
  },
  sheetTitle: {
    marginTop: 4,
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  sheetMeta: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  failed: {
    alignItems: 'center',
  },
  loading: {
    marginTop: 32,
  },
  retry: {
    marginTop: 14,
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.primary,
    justifyContent: 'center',
  },
  retryText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
  lead: {
    marginTop: 6,
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: '#1B5E34',
  },
  passed: {
    marginTop: 6,
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.primary,
  },
  count: {
    marginTop: 1,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.muted,
  },
});
