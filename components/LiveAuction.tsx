import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatBid, minManualRaise } from '@/data/auctions';
import { liveItemImage, upcomingShows, type LiveChatMessage, type LiveShow } from '@/data/live';
import { ChatMessageMenu } from '@/components/ChatMessageMenu';
import { ConsentCheck } from '@/components/ConsentCheck';
import { LiveStage } from '@/components/LiveStage';
import { useDirectoryStore } from '@/store/directory';
import { auctionConsentText } from '@/components/LotBidForm';
import { chosenRaise, manualRaise, RaiseChoices } from '@/components/RaiseChoices';
import { sendLiveMessage } from '@/lib/liveRoom';
import { sharePage } from '@/lib/share';
import { formatWhen } from '@/lib/when';
import { useAuthStore } from '@/store/auth';
import { useConsentStore } from '@/store/consents';
import { leastBid, useLiveStore } from '@/store/live';
import { useMutedStore } from '@/store/muted';
import { useShopStore } from '@/store/shop';
import { useNoticeStore } from '@/store/notices';
import { useToastStore } from '@/store/toast';
import { colors, fonts } from '@/theme/tokens';

type Segment = 'live' | 'soon' | 'past';

const bannerImage = require('../assets/images/hero-amethyst.jpg');

const segments: { id: Segment; label: string; icon: 'radio' | 'calendar-outline' | 'time-outline' }[] = [
  { id: 'live', label: 'Canlı Yayın', icon: 'radio' },
  { id: 'soon', label: 'Yaklaşan Yayınlar', icon: 'calendar-outline' },
  { id: 'past', label: 'Yayın Geçmişi', icon: 'time-outline' },
];

const avatarColors = ['#C8102E', '#8E1224', '#5C3A32', '#3E2A4A'];

const chatRefusal: Record<string, string> = {
  hizli: 'Çok hızlı yazıyorsun. Biraz bekle.',
  uygunsuz: 'Bu mesaj sohbet kurallarına uymuyor.',
  engelli: 'Sohbet hakkın kapatıldı. İletişim sayfasından bize yaz.',
};

export function LiveAuction() {
  const router = useRouter();
  const price = useLiveStore((state) => state.price);
  const messages = useLiveStore((state) => state.messages);
  const itemName = useLiveStore((state) => state.itemName);
  const soldId = useLiveStore((state) => state.soldId);
  const reminded = useLiveStore((state) => state.reminded);
  const placeBid = useLiveStore((state) => state.placeBid);
  const toggleReminder = useLiveStore((state) => state.toggleReminder);
  const pushNotice = useNoticeStore((state) => state.push);
  const session = useAuthStore((state) => state.session);
  const isGuest = session?.isGuest === true;
  const item = useLiveStore((state) => state.item);
  const logout = useAuthStore((state) => state.logout);
  const onAir = useLiveStore((state) => state.onAir);

  const [segment, setSegment] = useState<Segment>('live');
  const [preset, setPreset] = useState<number | null>(500);
  const [custom, setCustom] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [hearts, setHearts] = useState(3);
  const [viewers, setViewers] = useState(0);
  const [draft, setDraft] = useState('');
  const [aboutOpen, setAboutOpen] = useState(false);
  const pulledSale = useRef('');
  const shows = useDirectoryStore((state) => state.shows);
  const highlight = useDirectoryStore((state) => state.highlight);
  const refreshLiveRecords = useDirectoryStore((state) => state.refreshLiveRecords);
  const muted = useMutedStore((state) => state.muted);
  const clearMuted = useMutedStore((state) => state.clear);
  const accepted = useConsentStore((state) => state.auction);
  const refreshConsent = useConsentStore((state) => state.refresh);
  const acceptAuction = useConsentStore((state) => state.acceptAuction);
  const [checked, setChecked] = useState(false);
  const [bidding, setBidding] = useState(false);
  const [menuFor, setMenuFor] = useState<LiveChatMessage | null>(null);
  const liveUpcoming = upcomingShows(shows);
  const liveHistory = useDirectoryStore((state) => state.history);

  const raise = chosenRaise(preset, custom);
  const typed = custom.length > 0 ? manualRaise(custom) : preset;
  // Teklif yokken artış başlangıç fiyatının üstüne eklenir.
  const nextBid = (price > 0 ? price : item.opening) + (typed ?? 0);
  const canOpen = price === 0 && item.opening > 0;
  const itemImage = liveItemImage(item);
  const showToast = useToastStore((state) => state.show);
  const preview = liveUpcoming.slice(0, 2);
  const visibleChat = messages.filter((item) => !item.by || !muted.includes(item.by)).slice(expanded ? -8 : -4);

  useEffect(() => {
    void refreshLiveRecords();
    void refreshConsent();
  }, [refreshLiveRecords, refreshConsent, session?.userId]);

  useEffect(() => {
    if (!soldId || !session?.userId || pulledSale.current === soldId) {
      return;
    }
    // Kazananın kimliği herkese açılmaz. Üye kendi siparişlerini tazeler, kazandıysa orada görür.
    pulledSale.current = soldId;
    void useShopStore.getState().refreshOrders();
    void useNoticeStore.getState().refresh();
  }, [soldId, session?.userId]);

  async function submitBid(opening = false) {
    if (bidding) {
      return;
    }
    if (!opening && raise == null) {
      showToast(`En az ${minManualRaise} TL girebilirsin.`);
      return;
    }
    if (!accepted && !checked) {
      showToast('Teklif vermek için mezat kurallarını onayla.');
      return;
    }
    setBidding(true);
    if (accepted || (await acceptAuction())) {
      await placeBid(opening ? leastBid(price, item.opening) : nextBid);
    } else {
      showToast('Onay kaydedilemedi. İnternetini kontrol edip tekrar dene.');
    }
    setBidding(false);
  }

  async function submitDraft() {
    const text = draft.trim();
    if (!text) {
      return;
    }
    const result = await sendLiveMessage(text);
    if (!result?.accepted) {
      showToast(chatRefusal[result?.reason ?? ''] ?? 'Mesaj gönderilemedi. Tekrar dene.');
      return;
    }
    setDraft('');
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.banner}>
        <Image source={bannerImage} style={styles.bannerImage} resizeMode="cover" />
        <LinearGradient
          colors={['rgba(48,6,16,0.96)', 'rgba(70,8,22,0.78)', 'rgba(70,8,22,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.bannerShade}
        />
        <View style={styles.bannerCopy}>
          <View style={styles.bannerTitleRow}>
            <Ionicons name="radio" size={22} color={colors.white} />
            <Text style={styles.bannerTitle}>Canlı Mezat</Text>
          </View>
          <Text style={styles.bannerSubtitle}>
            TURKOPAL canlı yayın mezatlarına katıl, özel doğal taşlara anlık teklif ver!
          </Text>
        </View>
      </View>

      {segment === 'live' && !onAir ? (
        <View style={styles.emptyCard}>
          <Ionicons name="radio-outline" size={28} color={colors.primary} />
          <Text style={styles.emptyTitle}>Şu an canlı mezat yok</Text>
          <Text style={styles.emptyText}>Yayın açılınca lot, teklif ve görüntü burada belirir.</Text>
          {highlight ? (
            <View style={styles.next}>
              <Text style={styles.nextLabel}>Sıradaki ürün</Text>
              <Text style={styles.nextName}>{highlight.name}</Text>
              <Text style={styles.emptyText}>
                Lot #{highlight.lotNo} · {highlight.weight} · {highlight.origin}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {segment === 'live' && onAir ? (
        <View style={[styles.stage, expanded && styles.stageTall]}>
          <LiveStage onViewers={setViewers} />
          <LinearGradient
            colors={['rgba(18,6,10,0.25)', 'rgba(18,6,10,0.2)', 'rgba(18,6,10,0.92)']}
            style={styles.stageShade}
            pointerEvents="none"
          />
          <View style={styles.stageTop}>
            <View style={styles.livePill}>
              <Ionicons name="radio" size={12} color={colors.white} />
              <Text style={styles.liveText}>CANLI</Text>
            </View>
            <View style={styles.viewerPill}>
              <Ionicons name="eye-outline" size={13} color={colors.white} />
              <Text style={styles.viewerText}>{viewers.toLocaleString('tr-TR')}</Text>
            </View>
            <View style={styles.stageActions}>
              <Pressable
                style={styles.round}
                onPress={async () => {
                  const result = await sharePage(itemName || 'Canlı Mezat', '/canli-mezat');
                  if (result) {
                    pushNotice({ ...result, link: { screen: 'canli' } });
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Paylaş">
                <Ionicons name="share-social-outline" size={16} color={colors.white} />
              </Pressable>
              <Pressable
                style={styles.round}
                onPress={() => setExpanded((value) => !value)}
                accessibilityRole="button"
                accessibilityLabel={expanded ? 'Yayını küçült' : 'Yayını büyüt'}>
                <Ionicons name={expanded ? 'contract-outline' : 'expand-outline'} size={16} color={colors.white} />
              </Pressable>
            </View>
          </View>

          <View style={styles.chatArea} pointerEvents="box-none">
            <View style={styles.chat} pointerEvents="box-none">
              {visibleChat.map((message, index) => (
                <Pressable
                  key={message.id}
                  style={styles.bubble}
                  disabled={!message.by}
                  onPress={() => setMenuFor(message)}
                  accessibilityRole={message.by ? 'button' : undefined}
                  accessibilityHint={message.by ? 'Şikâyet et veya gizle' : undefined}>
                  <View style={[styles.avatar, { backgroundColor: avatarColors[index % avatarColors.length] }]}>
                    <Text style={styles.avatarText}>{message.name.slice(0, 1)}</Text>
                  </View>
                  <Text style={styles.bubbleText} numberOfLines={2}>
                    <Text style={styles.bubbleName}>{message.name} </Text>
                    {message.body}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.hearts}>
              {Array.from({ length: hearts }, (_, index) => (
                <Ionicons key={index} name="heart" size={index === hearts - 1 ? 22 : 16} color={colors.primary} />
              ))}
              <Pressable
                onPress={() => setHearts((count) => Math.min(count + 1, 6))}
                accessibilityRole="button"
                accessibilityLabel="Beğen">
                <Ionicons name="heart" size={26} color="#E23A4A" />
              </Pressable>
            </View>
          </View>

          {itemName ? (
            <View style={styles.lot}>
              {itemImage ? <Image source={itemImage} style={styles.lotPhoto} /> : null}
              <Pressable
                style={styles.lotCopy}
                disabled={!item.about}
                onPress={() => setAboutOpen(!aboutOpen)}
                accessibilityRole={item.about ? 'button' : undefined}
                accessibilityHint={item.about ? 'Açıklamanın tamamını gösterir' : undefined}>
                <Text style={styles.lotName}>{itemName}</Text>
                {item.about ? (
                  <Text style={styles.lotMeta} numberOfLines={aboutOpen ? undefined : 2}>
                    {item.about}
                  </Text>
                ) : null}
              </Pressable>
              <View style={styles.lotPrice}>
                <Text style={styles.priceLabel}>{price > 0 ? 'Mevcut Teklif' : canOpen ? 'Başlangıç fiyatı' : 'Teklif'}</Text>
                <Text style={styles.price}>{price > 0 ? formatBid(price) : canOpen ? formatBid(item.opening) : 'Teklif yok'}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.lot}>
              <Text style={styles.lotName}>Ürün bekleniyor</Text>
            </View>
          )}

          {isGuest ? null : (
            <View style={styles.composer}>
              <TextInput
                value={draft}
                onChangeText={(text) => setDraft(text.slice(0, 120))}
                placeholder="Mesaj yaz"
                placeholderTextColor="rgba(255,255,255,0.55)"
                style={styles.composerInput}
                maxLength={120}
                returnKeyType="send"
                onSubmitEditing={() => {
                  void submitDraft();
                }}
                accessibilityLabel="Mesaj yaz"
              />
              <Pressable
                style={styles.composerSend}
                onPress={() => {
                  void submitDraft();
                }}
                accessibilityRole="button"
                accessibilityLabel="Mesajı gönder">
                <Ionicons name="send" size={16} color={colors.white} />
              </Pressable>
            </View>
          )}

          {itemName && isGuest ? (
            <View style={styles.guestBox}>
              <Text style={styles.guestText}>Misafir olarak teklif veremezsin.</Text>
              <Pressable style={styles.bid} onPress={logout} accessibilityRole="button" accessibilityLabel="Teklif vermek için giriş yap">
                <Text style={styles.bidText}>Giriş yap</Text>
              </Pressable>
            </View>
          ) : itemName ? (
            <>
              <RaiseChoices
                overlay
                preset={preset}
                custom={custom}
                onPreset={(amount) => {
                  setPreset(amount);
                  setCustom('');
                }}
                onCustom={(text) => {
                  setCustom(text);
                  setPreset(null);
                }}
              />

              {accepted ? null : (
                <ConsentCheck
                  light
                  checked={checked}
                  onChange={setChecked}
                  label={auctionConsentText}
                  links={[{ id: 'mezat', label: 'Mezat kuralları' }]}
                />
              )}
              {canOpen ? (
                <Pressable
                  style={[styles.bid, styles.bidOpening, bidding && styles.bidBusy]}
                  disabled={bidding}
                  onPress={() => void submitBid(true)}
                  accessibilityRole="button">
                  <Text style={styles.bidText}>Başlangıç fiyatını ver ({formatBid(item.opening)})</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={[styles.bid, bidding && styles.bidBusy]}
                disabled={bidding}
                onPress={() => void submitBid()}
                accessibilityRole="button">
                <MaterialCommunityIcons name="gavel" size={16} color={colors.white} />
                <Text style={styles.bidText}>Teklif Ver ({formatBid(nextBid)})</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}

      {muted.length > 0 && segment === 'live' ? (
        <Pressable style={styles.unmute} onPress={clearMuted} accessibilityRole="button">
          <Text style={styles.seeAll}>Gizlediğin {muted.length} kişiyi yeniden göster</Text>
        </Pressable>
      ) : null}
      {menuFor ? <ChatMessageMenu message={menuFor} isAdmin={false} onClose={() => setMenuFor(null)} /> : null}

      <View style={styles.segments}>
        {segments.map((item) => {
          const selected = segment === item.id;
          return (
            <Pressable
              key={item.id}
              style={[styles.segment, selected && styles.segmentSelected]}
              onPress={() => setSegment(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}>
              <Ionicons name={item.icon} size={14} color={selected ? colors.white : colors.text} />
              <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {segment === 'past' ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Yayın Geçmişi</Text>
          {liveHistory.length === 0 ? <Text style={styles.none}>Henüz canlı mezat satışı yok.</Text> : null}
          {liveHistory.map((item) => (
            <View key={item.id} style={styles.show}>
              <Image source={item.image} style={styles.showPhoto} />
              <Pressable
                style={styles.showCopy}
                onPress={() => router.push({ pathname: '/yayin/[id]', params: { id: item.id } })}
                accessibilityRole="button"
                accessibilityLabel={`${item.name} yayını`}>
                <Text style={styles.showName}>{item.name}</Text>
                <Text style={styles.showLine}>
                  Son Teklif <Text style={styles.showPrice}>{formatBid(item.price)}</Text>
                </Text>
                <View style={styles.whenRow}>
                  <Ionicons name="calendar-outline" size={12} color={colors.muted} />
                  <Text style={styles.when}>{formatWhen(item.soldAt)}</Text>
                </View>
              </Pressable>
              <Text style={styles.closed}>Kapandı</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>
              {segment === 'soon' ? 'Yaklaşan Yayınlar' : 'Yaklaşan Canlı Mezatlar'}
            </Text>
            {segment === 'live' ? (
              <Pressable onPress={() => setSegment('soon')} accessibilityRole="button">
                <Text style={styles.seeAll}>Tüm Yayınları Gör →</Text>
              </Pressable>
            ) : null}
          </View>
          {liveUpcoming.length === 0 ? (
            <Text style={styles.none}>Planlanmış yayın yok. Yeni yayınlar burada görünür.</Text>
          ) : null}
          {(segment === 'soon' ? liveUpcoming : preview).map((show) => (
            <ShowCard
              key={show.id}
              show={show}
              reminded={reminded.includes(show.id)}
              onRemind={() => toggleReminder(show.id, show.name)}
              onOpen={() => router.push({ pathname: '/yayin/[id]', params: { id: show.id } })}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function ShowCard({
  show,
  reminded,
  onRemind,
  onOpen,
}: {
  show: LiveShow;
  reminded: boolean;
  onRemind: () => void;
  onOpen: () => void;
}) {
  return (
    <View style={styles.show}>
      <Image source={show.image} style={styles.showPhoto} />
      <Pressable
        style={styles.showCopy}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${show.name} yayını`}>
        <Text style={styles.showName}>{show.name}</Text>
        <Text style={styles.showLine}>
          Açılış: <Text style={styles.showPrice}>{formatBid(show.opening)}</Text>
        </Text>
        <View style={styles.whenRow}>
          <Ionicons name="calendar-outline" size={12} color={colors.muted} />
          <Text style={styles.when}>{show.startsAt ? formatWhen(show.startsAt) : ''}</Text>
        </View>
      </Pressable>
      <Pressable
        style={[styles.remind, reminded && styles.remindOn]}
        onPress={onRemind}
        accessibilityRole="button"
        accessibilityLabel={reminded ? 'Hatırlatmayı kaldır' : `${show.name} için hatırlat`}>
        <Ionicons name={reminded ? 'notifications' : 'notifications-outline'} size={13} color={colors.primary} />
        <Text style={styles.remindText}>{reminded ? 'Kuruldu' : 'Hatırlat'}</Text>
      </Pressable>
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
    minHeight: 132,
    paddingVertical: 14,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#3A0812',
  },
  bannerImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  bannerShade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: '78%',
  },
  bannerCopy: {
    flex: 1,
    width: '70%',
    paddingHorizontal: 16,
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
  emptyCard: {
    marginTop: 14,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingHorizontal: 20,
    paddingVertical: 36,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: 12,
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    textAlign: 'center',
  },
  stage: {
    marginTop: 14,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#14080C',
    padding: 10,
    minHeight: 430,
    justifyContent: 'flex-end',
  },
  stageTall: {
    minHeight: 520,
  },
  stageShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  stageTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 13,
    backgroundColor: colors.primary,
  },
  liveText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.white,
  },
  viewerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 13,
    backgroundColor: 'rgba(20,10,12,0.55)',
  },
  viewerText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.white,
  },
  stageActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    gap: 8,
  },
  round: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(20,10,12,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatArea: {
    marginTop: 40,
    marginBottom: 8,
    minHeight: 150,
    justifyContent: 'flex-end',
  },
  chat: {
    marginRight: 46,
    gap: 6,
  },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingRight: 10,
    paddingLeft: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(20,10,12,0.62)',
  },
  avatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.white,
  },
  bubbleText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 14,
    color: colors.white,
  },
  bubbleName: {
    fontFamily: fonts.bold,
  },
  hearts: {
    position: 'absolute',
    right: 2,
    bottom: 0,
    alignItems: 'center',
    gap: 6,
  },
  lot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(28,10,14,0.72)',
  },
  lotPhoto: {
    width: 46,
    height: 46,
    borderRadius: 10,
  },
  lotCopy: {
    flex: 1,
    minWidth: 0,
  },
  lotName: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.white,
  },
  lotMeta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.75)',
  },
  lotPrice: {
    alignItems: 'flex-end',
  },
  priceLabel: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.75)',
  },
  price: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: '#FF4B63',
  },
  bid: {
    marginTop: 8,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bidText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.white,
  },
  composer: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  composerInput: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(28,10,14,0.72)',
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.white,
  },
  composerSend: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestBox: {
    marginTop: 8,
  },
  guestText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
    textAlign: 'center',
  },
  segments: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 8,
  },
  segment: {
    flex: 1,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  segmentSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  segmentText: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.text,
  },
  segmentTextSelected: {
    fontFamily: fonts.semibold,
    color: colors.white,
  },
  section: {
    marginTop: 16,
    gap: 10,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  seeAll: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.primary,
  },
  show: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  showPhoto: {
    width: 64,
    height: 64,
    borderRadius: 12,
  },
  showCopy: {
    flex: 1,
    minWidth: 0,
  },
  showName: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.text,
  },
  showLine: {
    marginTop: 3,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.muted,
  },
  showPrice: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  whenRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  when: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.muted,
  },
  remind: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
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
  closed: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.muted,
  },
  bidOpening: {
    backgroundColor: colors.primaryDark,
  },
  bidBusy: {
    opacity: 0.6,
  },
  next: {
    marginTop: 16,
    alignItems: 'center',
  },
  nextLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.primary,
  },
  nextName: {
    marginTop: 2,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
    textAlign: 'center',
  },
  none: {
    marginTop: 8,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  unmute: {
    marginTop: 12,
    minHeight: 32,
    justifyContent: 'center',
  },
});
