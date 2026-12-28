import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  ActionButton,
  ChoiceField,
  ImageField,
  ManageField,
  manageStyles,
  wholeAmount,
} from '@/components/admin/bits';
import { LivePanel } from '@/components/admin/LivePanel';
import { ObsSetup } from '@/components/admin/ObsSetup';
import { ProductPicker } from '@/components/admin/ProductPicker';
import { ChatMessageMenu } from '@/components/ChatMessageMenu';
import { HostPreview } from '@/components/HostPreview';
import { LiveStage } from '@/components/LiveStage';
import { formatBid } from '@/data/auctions';
import { liveItemImage, upcomingShows, type LiveChatMessage } from '@/data/live';
import { uploadCatalogImage, type PickedImage } from '@/lib/catalogImage';
import { openLiveItem, sellLiveItem, sendLiveMessage, startLive, stopLive, undoLiveBid } from '@/lib/liveRoom';
import { useBroadcast } from '@/lib/useBroadcast';
import { useDirectoryStore } from '@/store/directory';
import { useLiveStore } from '@/store/live';
import { useToastStore } from '@/store/toast';
import { colors, fonts } from '@/theme/tokens';

type Source = 'telefon' | 'obs';
type Draft = { name: string; about: string; opening: string; productId?: string; showId?: string };

const blank: Draft = { name: '', about: '', opening: '' };

const sources: { id: Source; label: string }[] = [
  { id: 'telefon', label: 'Telefon kamerası' },
  { id: 'obs', label: 'Bilgisayar (OBS)' },
];

// Yönetici yayını burada hazırlar, önizler, başlatır ve yönetir.
export function LiveDesk({ visible }: { visible: boolean }) {
  const onAir = useLiveStore((state) => state.onAir);
  const itemName = useLiveStore((state) => state.itemName);
  const price = useLiveStore((state) => state.price);
  const item = useLiveStore((state) => state.item);
  const products = useDirectoryStore((state) => state.products);
  const shows = useDirectoryStore((state) => state.shows);
  const refreshLiveRecords = useDirectoryStore((state) => state.refreshLiveRecords);
  const showToast = useToastStore((state) => state.show);
  const cast = useBroadcast();

  const [draft, setDraft] = useState<Draft>(blank);
  const [image, setImage] = useState<PickedImage | null>(null);
  const [uploaded, setUploaded] = useState<{ uri: string; path: string } | null>(null);
  const [source, setSource] = useState<Source>('telefon');
  // Bilgiler tamam, önizleme açık
  const [ready, setReady] = useState(false);
  // Açık yayını bu ekran yönetiyor
  const [engaged, setEngaged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const [obsPicture, setObsPicture] = useState(false);
  const [obsViewers, setObsViewers] = useState(0);
  const wasOnAir = useRef(onAir);

  const { open: openCamera, close: closeCamera, phase } = cast;
  const byPhone = source === 'telefon';
  const running = onAir && engaged;
  const staged = running || (ready && !onAir);

  useEffect(() => {
    void refreshLiveRecords();
  }, [refreshLiveRecords]);

  // Başka bölüme geçilince önizleme kamerası kapanır, geri dönünce açılır. Yayındaysa dokunulmaz.
  useEffect(() => {
    if (!byPhone || !ready || onAir || phase === 'baglaniyor' || phase === 'yayinda') {
      return;
    }
    if (!visible) {
      closeCamera();
    } else if (phase === 'kapali' && !cast.problem) {
      void openCamera();
    }
  }, [byPhone, cast.problem, closeCamera, onAir, openCamera, phase, ready, visible]);

  // Yayın başka bir yerden bitirildiyse kamera açık kalmaz.
  useEffect(() => {
    if (wasOnAir.current && !onAir) {
      closeCamera();
      setEngaged(false);
      setReady(false);
      setEnding(false);
    }
    wasOnAir.current = onAir;
  }, [closeCamera, onAir]);

  const work = async (task: () => Promise<string | null>) => {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    const message = await task();
    setBusy(false);
    setError(message);
  };

  const product = products.find((entry) => entry.id === draft.productId);
  const planned = shows.find((entry) => entry.id === draft.showId);
  const draftImage = image ? { uri: image.uri } : (product?.image ?? planned?.image ?? null);

  const prepare = () =>
    work(async () => {
      if (draft.name.trim().length < 2) {
        return 'Yayın başlığını yaz.';
      }
      if (!Number(wholeAmount(draft.opening))) {
        return 'Başlangıç fiyatını kuruşsuz bir sayı olarak yaz.';
      }
      if (image && uploaded?.uri !== image.uri) {
        const result = await uploadCatalogImage(image);
        if (!result.path) {
          return result.message;
        }
        setUploaded({ uri: image.uri, path: result.path });
      }
      if (byPhone) {
        void openCamera();
      }
      setReady(true);
      return null;
    });

  const start = () =>
    work(async () => {
      if (byPhone) {
        const problem = await cast.connect();
        if (problem) {
          return problem;
        }
      }
      const problem = await startLive({
        name: draft.name,
        about: draft.about,
        opening: wholeAmount(draft.opening),
        imagePath: image && uploaded?.uri === image.uri ? uploaded.path : undefined,
        productId: draft.productId,
        showId: draft.showId,
      });
      if (problem) {
        if (byPhone) {
          cast.leave();
        }
        return problem;
      }
      setEngaged(true);
      setReady(false);
      setDraft(blank);
      setImage(null);
      setUploaded(null);
      return null;
    });

  // Uygulama yeniden açıldıysa ya da bağlantı koptuysa açık yayına görüntü yeniden verilir.
  const resume = (next: Source) =>
    work(async () => {
      setSource(next);
      setEngaged(true);
      if (next === 'obs') {
        return null;
      }
      return (await openCamera()) ? cast.connect() : null;
    });

  const finish = () =>
    work(async () => {
      const problem = await stopLive();
      if (problem) {
        return problem;
      }
      closeCamera();
      setEngaged(false);
      setReady(false);
      setEnding(false);
      void refreshLiveRecords();
      return null;
    });

  const lost = running && byPhone && phase !== 'yayinda' && phase !== 'baglaniyor' && phase !== 'aciliyor';
  const viewers = byPhone ? cast.viewers : Math.max(0, obsViewers - 1);
  const shownImage = running ? liveItemImage(item) : draftImage;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Canlı yayın</Text>

      {onAir && !engaged ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Yayın şu an açık</Text>
          <Text style={styles.text}>
            Müşteriler yayını açık görüyor ama bu ekrandan görüntü gitmiyor. Devam edebilir veya bitirebilirsin.
          </Text>
          <View style={styles.row}>
            <ActionButton label="Telefon kamerasıyla devam et" strong disabled={busy} onPress={() => void resume('telefon')} />
            <ActionButton label="OBS ile devam et" disabled={busy} onPress={() => void resume('obs')} />
            <ActionButton label="Yayını bitir" disabled={busy} onPress={() => void finish()} />
          </View>
        </View>
      ) : null}

      {staged ? (
        <>
          <StayAwake />
          <View style={styles.stage}>
            {byPhone ? (
              cast.camera ? (
                <HostPreview track={cast.camera} mirror={cast.facing === 'user'} />
              ) : null
            ) : visible || running ? (
              <LiveStage silent onPicture={setObsPicture} onViewers={setObsViewers} />
            ) : null}
            {byPhone && phase === 'aciliyor' ? <ActivityIndicator style={styles.center} color={colors.white} /> : null}
            <View style={styles.stageTop}>
              <View style={[styles.pill, running && styles.pillLive]}>
                <Text style={styles.pillText}>{running ? 'CANLI' : 'HAZIR · KİMSE GÖRMÜYOR'}</Text>
              </View>
              {running ? (
                <View style={styles.pill}>
                  <Ionicons name="eye-outline" size={13} color={colors.white} />
                  <Text style={styles.pillText}>{viewers}</Text>
                </View>
              ) : null}
              {byPhone && cast.camera ? (
                <Pressable
                  style={[styles.flip, cast.flipping && styles.off]}
                  disabled={cast.flipping}
                  onPress={() => {
                    void cast.flip().then((ok) => {
                      if (!ok) {
                        showToast('Diğer kamera açılamadı.');
                      }
                    });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={cast.facing === 'user' ? 'Arka kameraya geç' : 'Ön kameraya geç'}>
                  <Ionicons name="camera-reverse-outline" size={22} color={colors.white} />
                </Pressable>
              ) : null}
            </View>
            <View style={styles.stageItem}>
              {shownImage && (!running || itemName) ? <Image source={shownImage} style={styles.itemPhoto} /> : null}
              <View style={styles.itemCopy}>
                <Text style={styles.itemName} numberOfLines={2}>
                  {running ? itemName || 'Ürün bekleniyor' : draft.name}
                </Text>
                <Text style={styles.itemPrice}>
                  {running
                    ? price > 0
                      ? `Güncel teklif ${formatBid(price)}`
                      : item.opening > 0
                        ? `Başlangıç ${formatBid(item.opening)} · teklif yok`
                        : itemName
                          ? 'Teklif yok'
                          : ''
                    : `Başlangıç ${formatBid(Number(wholeAmount(draft.opening)))}`}
                </Text>
              </View>
            </View>
          </View>
        </>
      ) : null}

      {staged && byPhone && cast.problem ? <Text style={manageStyles.error}>{cast.problem}</Text> : null}
      {error ? <Text style={manageStyles.error}>{error}</Text> : null}

      {ready && !onAir ? (
        <>
          <Text style={styles.text}>
            {byPhone
              ? 'Görüntüyü ayarla. Başlatana kadar kimse seni görmez.'
              : obsPicture
                ? 'OBS bağlandı. Başlatana kadar kimse görmez.'
                : 'OBS görüntüsü bekleniyor. Görüntü gelince başlatabilirsin.'}
          </Text>
          <BigButton
            label={busy ? 'Yayın açılıyor…' : 'Yayını başlat'}
            icon="radio"
            disabled={busy || (byPhone ? phase !== 'hazir' : !obsPicture)}
            onPress={() => void start()}
          />
          <View style={styles.row}>
            {byPhone && phase === 'kapali' ? (
              <ActionButton label="Kamerayı yeniden aç" onPress={() => void openCamera()} />
            ) : null}
            <ActionButton
              label="Bilgileri düzenle"
              disabled={busy}
              onPress={() => {
                closeCamera();
                setReady(false);
              }}
            />
          </View>
          {byPhone ? null : <ObsSetup />}
        </>
      ) : null}

      {running ? (
        <>
          {lost ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Görüntü gitmiyor</Text>
              <Text style={styles.text}>Bağlantı koptu. Yayın hâlâ açık, yeniden bağlan.</Text>
              <View style={styles.row}>
                <ActionButton label="Yeniden bağlan" strong disabled={busy} onPress={() => void resume('telefon')} />
              </View>
            </View>
          ) : null}
          {!byPhone && !obsPicture ? <Text style={styles.text}>OBS görüntüsü bekleniyor. OBS’te “Yayını Başlat”a bas.</Text> : null}
          <Controls />
          <Chat />
          {ending ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Yayın bitsin mi?</Text>
              {price > 0 ? (
                <Text style={styles.text}>
                  {itemName} için {formatBid(price)} teklif var ama “Satıldı” demedin. Bitirirsen satış oluşmaz.
                </Text>
              ) : null}
              <View style={styles.row}>
                <ActionButton label="Evet, bitir" strong disabled={busy} onPress={() => void finish()} />
                <ActionButton label="Vazgeç" onPress={() => setEnding(false)} />
              </View>
            </View>
          ) : (
            <BigButton label="Yayını bitir" icon="stop" quiet disabled={busy} onPress={() => setEnding(true)} />
          )}
          {byPhone ? null : <ObsSetup />}
        </>
      ) : null}

      {!onAir && !ready ? (
        <>
          <Text style={styles.text}>
            Önce ilk ürünün bilgilerini gir. Kamera önizlemede açılır, yayın ancak “Yayını başlat” deyince başlar.
          </Text>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Yayını hazırla</Text>
            {upcomingShows(shows).length > 0 ? (
              <ChoiceField
                label="Planladığın yayından doldur"
                choices={upcomingShows(shows).slice(0, 6).map((show) => ({ id: show.id, label: show.name }))}
                value={draft.showId ?? ''}
                onChange={(id) => {
                  const show = shows.find((entry) => entry.id === id);
                  if (show) {
                    setDraft({ name: show.name, about: show.about, opening: String(show.opening), showId: show.id });
                    setImage(null);
                  }
                }}
              />
            ) : null}
            <ProductPicker
              value={draft.productId}
              onChange={(next) =>
                setDraft(
                  next
                    ? { ...draft, name: next.name, about: next.description, productId: next.id, showId: undefined }
                    : { ...draft, productId: undefined },
                )
              }
            />
            <ManageField label="Başlık" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
            <ImageField current={draftImage} picked={image} onPick={setImage} />
            <ManageField
              label="İçerik (ürün açıklaması)"
              value={draft.about}
              onChange={(about) => setDraft({ ...draft, about })}
              multiline
            />
            <ManageField
              label="Başlangıç fiyatı (TL)"
              value={draft.opening}
              onChange={(opening) => setDraft({ ...draft, opening })}
              keyboard="number-pad"
            />
            <ChoiceField label="Görüntü nereden gelecek?" choices={sources} value={source} onChange={setSource} />
          </View>
          <BigButton
            label={busy ? 'Hazırlanıyor…' : 'Hazırla ve önizle'}
            icon="videocam-outline"
            disabled={busy}
            onPress={() => void prepare()}
          />
          <View style={styles.records}>
            <LivePanel />
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

// Yayın ve önizleme sırasında telefon ekranı kararmaz.
function StayAwake() {
  useKeepAwake();
  return null;
}

function BigButton({
  label,
  icon,
  onPress,
  disabled,
  quiet,
}: {
  label: string;
  icon: 'radio' | 'stop' | 'videocam-outline';
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <Pressable
      style={[styles.big, quiet && styles.bigQuiet, disabled && styles.off]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button">
      <Ionicons name={icon} size={18} color={quiet ? colors.primary : colors.white} />
      <Text style={[styles.bigText, quiet && styles.bigTextQuiet]}>{label}</Text>
    </Pressable>
  );
}

// Yayındaki ürünü satar, son teklifi geri alır, sıradaki ürünü açar.
function Controls() {
  const itemName = useLiveStore((state) => state.itemName);
  const price = useLiveStore((state) => state.price);
  const showToast = useToastStore((state) => state.show);
  const [name, setName] = useState('');
  const [opening, setOpening] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<'sat' | 'degistir' | null>(null);

  const run = async (task: () => Promise<string>) => {
    if (busy) {
      return;
    }
    setBusy(true);
    const message = await task();
    setBusy(false);
    setAsking(null);
    showToast(message);
  };

  const openNext = () =>
    run(async () => {
      const result = await openLiveItem(name, Number(wholeAmount(opening)) || 0);
      if (!result?.accepted) {
        return 'Ürün açılamadı. Tekrar dene.';
      }
      setName('');
      setOpening('');
      return 'Ürün açıldı.';
    });

  return (
    <View style={styles.card}>
      {itemName ? (
        <>
          <Text style={styles.cardTitle}>{itemName}</Text>
          <Text style={styles.text}>{price > 0 ? `Güncel teklif ${formatBid(price)}` : 'Henüz teklif yok.'}</Text>
          {asking === 'sat' ? (
            <View style={styles.row}>
              <ActionButton
                label={`Evet, ${formatBid(price)} ile satıldı`}
                strong
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    const result = await sellLiveItem();
                    return result?.accepted
                      ? 'Satıldı. Sipariş, Siparişler bölümünde.'
                      : result
                        ? 'Henüz teklif yok.'
                        : 'Satış kaydedilemedi. Tekrar dene.';
                  })
                }
              />
              <ActionButton label="Vazgeç" onPress={() => setAsking(null)} />
            </View>
          ) : (
            <View style={styles.row}>
              <ActionButton label="Satıldı" strong disabled={busy || price <= 0} onPress={() => setAsking('sat')} />
              <ActionButton
                label="Son teklifi geri al"
                disabled={busy || price <= 0}
                onPress={() =>
                  void run(async () => {
                    const result = await undoLiveBid();
                    return result?.accepted
                      ? 'Son teklif geri alındı.'
                      : result
                        ? 'Geri alınacak teklif yok.'
                        : 'Teklif geri alınamadı. Tekrar dene.';
                  })
                }
              />
            </View>
          )}
          <View style={styles.split} />
        </>
      ) : null}
      <Text style={styles.cardTitle}>Sıradaki ürün</Text>
      <ManageField label="Ürün adı" value={name} onChange={(text) => setName(text.slice(0, 80))} />
      <ManageField
        label="Başlangıç fiyatı (TL, boş bırakabilirsin)"
        value={opening}
        onChange={setOpening}
        keyboard="number-pad"
      />
      {asking === 'degistir' ? (
        <Text style={manageStyles.error}>
          {itemName} için verilen {formatBid(price)} teklif silinecek.
        </Text>
      ) : null}
      <View style={styles.row}>
        <ActionButton
          label={asking === 'degistir' ? 'Yine de yeni ürünü aç' : 'Ürünü aç'}
          strong
          disabled={busy || !name.trim()}
          onPress={() => {
            if (opening.trim() && !wholeAmount(opening)) {
              showToast('Başlangıç fiyatını kuruşsuz yaz.');
              return;
            }
            if (itemName && price > 0 && asking !== 'degistir') {
              setAsking('degistir');
              return;
            }
            void openNext();
          }}
        />
        {asking === 'degistir' ? <ActionButton label="Vazgeç" onPress={() => setAsking(null)} /> : null}
      </View>
    </View>
  );
}

function Chat() {
  const messages = useLiveStore((state) => state.messages);
  const showToast = useToastStore((state) => state.show);
  const [text, setText] = useState('');
  const [menuFor, setMenuFor] = useState<LiveChatMessage | null>(null);

  const send = async () => {
    if (!text.trim()) {
      return;
    }
    const result = await sendLiveMessage(text);
    if (result?.accepted) {
      setText('');
      return;
    }
    showToast(result?.reason === 'hizli' ? 'Çok hızlı yazıyorsun. Biraz bekle.' : 'Mesaj gönderilemedi. Tekrar dene.');
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Sohbet ve teklifler</Text>
      {messages.length === 0 ? <Text style={styles.text}>Henüz mesaj yok.</Text> : null}
      {messages.slice(-12).map((message) => (
        <Pressable
          key={message.id}
          style={styles.message}
          disabled={!message.by}
          onPress={() => setMenuFor(message)}
          accessibilityRole={message.by ? 'button' : undefined}
          accessibilityHint={message.by ? 'Mesajı sil veya üyeyi engelle' : undefined}>
          <Text style={styles.messageText}>
            <Text style={styles.messageName}>{message.name} </Text>
            {message.body}
          </Text>
        </Pressable>
      ))}
      <View style={styles.composer}>
        <TextInput
          value={text}
          onChangeText={(value) => setText(value.slice(0, 120))}
          placeholder="Mesaj yaz"
          placeholderTextColor={colors.muted}
          style={styles.input}
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          accessibilityLabel="Mesaj yaz"
        />
        <Pressable style={styles.send} onPress={() => void send()} accessibilityRole="button" accessibilityLabel="Mesajı gönder">
          <Ionicons name="send" size={16} color={colors.white} />
        </Pressable>
      </View>
      {menuFor ? <ChatMessageMenu message={menuFor} isAdmin onClose={() => setMenuFor(null)} /> : null}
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
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
    marginBottom: 6,
  },
  text: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  card: {
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  row: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  records: {
    marginTop: 24,
  },
  split: {
    marginVertical: 14,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
  },
  stage: {
    marginTop: 8,
    marginBottom: 6,
    height: 440,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#14080C',
    justifyContent: 'space-between',
  },
  center: {
    position: 'absolute',
    top: 200,
    alignSelf: 'center',
  },
  stageTop: {
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pill: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(20,10,12,0.66)',
  },
  pillLive: {
    backgroundColor: colors.primary,
  },
  pillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.white,
  },
  flip: {
    marginLeft: 'auto',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,10,12,0.66)',
  },
  stageItem: {
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(20,10,12,0.66)',
  },
  itemPhoto: {
    width: 52,
    height: 52,
    borderRadius: 10,
  },
  itemCopy: {
    flex: 1,
  },
  itemName: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.white,
  },
  itemPrice: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
  },
  big: {
    marginTop: 14,
    minHeight: 50,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
  },
  bigQuiet: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  bigText: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.white,
  },
  bigTextQuiet: {
    color: colors.primary,
  },
  off: {
    opacity: 0.45,
  },
  message: {
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  messageText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
  },
  messageName: {
    fontFamily: fonts.bold,
  },
  composer: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
});
