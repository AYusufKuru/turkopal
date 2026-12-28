import { useState } from 'react';
import { Text, View } from 'react-native';

import {
  ActionButton,
  ImageField,
  ManageField,
  manageStyles,
  RecordCard,
  RemovedRow,
  saveWithImage,
  wholeAmount,
} from '@/components/admin/bits';
import { ProductPicker } from '@/components/admin/ProductPicker';
import { formatBid } from '@/data/auctions';
import type { LiveHistory, LiveShow } from '@/data/live';
import type { PickedImage } from '@/lib/catalogImage';
import { formatWhen, parseWhen, whenInput } from '@/lib/when';
import { useDirectoryStore } from '@/store/directory';
import { useLiveStore } from '@/store/live';
import { useSettingsStore } from '@/store/settings';

type Draft = { name: string; when: string; amount: string; about?: string; productId?: string };

const whenHelp = 'Zamanı 25.12.2026 20:30 biçiminde yaz.';

export function LivePanel() {
  const shows = useDirectoryStore((state) => state.shows);
  const history = useDirectoryStore((state) => state.history);
  const highlight = useDirectoryStore((state) => state.highlight);
  const removed = useDirectoryStore((state) => state.removed);
  const products = useDirectoryStore((state) => state.products);
  const saveShow = useDirectoryStore((state) => state.saveShow);
  const saveSale = useDirectoryStore((state) => state.saveSale);
  const setActive = useDirectoryStore((state) => state.setLiveRecordActive);
  const saveHighlight = useSettingsStore((state) => state.saveHighlight);
  const livePrice = useLiveStore((state) => state.price);

  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ name: '', when: '', amount: '' });
  const [lot, setLot] = useState({ name: '', lotNo: '', weight: '', origin: '' });
  const [image, setImage] = useState<PickedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (id: string, next: Draft) => {
    setConfirming(null);
    setEditing(id);
    setDraft(next);
    setImage(null);
    setError(null);
  };

  const run = async (work: () => Promise<string | null>) => {
    setBusy(true);
    const message = await work();
    setBusy(false);
    setError(message);
    if (!message) {
      setEditing(null);
      setConfirming(null);
    }
  };

  const saveUpcoming = (id: string | null) => {
    const startsAt = parseWhen(draft.when);
    if (startsAt == null) {
      setError(whenHelp);
      return;
    }
    void run(() =>
      saveWithImage(image, (imagePath) =>
        saveShow(id, {
          name: draft.name,
          about: draft.about ?? '',
          opening: wholeAmount(draft.amount),
          startsAt,
          imagePath,
          productId: draft.productId,
        }),
      ),
    );
  };

  const savePast = (id: string) => {
    const soldAt = parseWhen(draft.when);
    if (soldAt == null) {
      setError(whenHelp);
      return;
    }
    void run(() =>
      saveWithImage(image, (imagePath) =>
        saveSale(id, { name: draft.name, price: wholeAmount(draft.amount), soldAt, imagePath }),
      ),
    );
  };

  const chosen = products.find((entry) => entry.id === draft.productId);

  const form = (item: LiveShow | LiveHistory | null, amountLabel: string, isShow: boolean) => (
    <View>
      {isShow ? (
        <ProductPicker
          value={draft.productId}
          onChange={(product) =>
            setDraft(
              product
                ? { ...draft, name: product.name, about: product.description, productId: product.id }
                : { ...draft, productId: undefined },
            )
          }
        />
      ) : null}
      <ImageField current={chosen?.image ?? item?.image ?? null} picked={image} onPick={setImage} />
      {chosen && !image ? (
        <Text style={manageStyles.empty}>Ürünün fotoğrafı kullanılacak. İstersen başka fotoğraf seç.</Text>
      ) : null}
      <ManageField label="Ad" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
      <ManageField
        label="Zaman (gün.ay.yıl saat:dakika)"
        value={draft.when}
        onChange={(when) => setDraft({ ...draft, when })}
        placeholder="25.12.2026 20:30"
      />
      <ManageField
        label={amountLabel}
        value={draft.amount}
        onChange={(amount) => setDraft({ ...draft, amount })}
        keyboard="number-pad"
      />
      {isShow ? (
        <ManageField
          label="İçerik (isteğe bağlı)"
          value={draft.about ?? ''}
          onChange={(about) => setDraft({ ...draft, about })}
          multiline
        />
      ) : null}
    </View>
  );

  const card = (kind: 'yayin' | 'satis', item: { id: string; name: string }) => ({
    editing: editing === item.id,
    confirming: confirming === item.id,
    error: editing === item.id || confirming === item.id ? error : null,
    busy: busy && (editing === item.id || confirming === item.id),
    onClose: () => setEditing(null),
    onAsk: () => {
      setEditing(null);
      setError(null);
      setConfirming(item.id);
    },
    onConfirm: () => void run(() => setActive(kind, item.id, false)),
    onCancelAsk: () => setConfirming(null),
  });

  return (
    <>
      <RecordCard
        title={highlight?.name ?? 'Sıradaki canlı ürün'}
        meta={
          highlight
            ? `Lot #${highlight.lotNo} · ${highlight.weight} · ${highlight.origin}${livePrice > 0 ? ` · güncel canlı teklif ${formatBid(livePrice)}` : ''}`
            : 'Girersen canlı mezat sayfasında ve aramada görünür.'
        }
        editing={editing === 'live'}
        confirming={false}
        error={editing === 'live' ? error : null}
        busy={busy && editing === 'live'}
        onEdit={() => {
          open('live', { name: '', when: '', amount: '' });
          setLot(highlight ?? { name: '', lotNo: '', weight: '', origin: '' });
        }}
        onClose={() => setEditing(null)}
        onSave={() => {
          const next = {
            name: lot.name.trim(),
            lotNo: lot.lotNo.trim(),
            weight: lot.weight.trim(),
            origin: lot.origin.trim(),
          };
          // Ad boş bırakılırsa öne çıkan ürün kaldırılır.
          if (next.name && (next.name.length < 2 || !next.lotNo || !next.weight || next.origin.length < 2)) {
            setError('Ad, numara, ağırlık ve menşei gerekli.');
            return;
          }
          void run(() => saveHighlight(next));
        }}>
        <ManageField label="Ad" value={lot.name} onChange={(name) => setLot({ ...lot, name })} />
        <ManageField label="Lot no" value={lot.lotNo} onChange={(lotNo) => setLot({ ...lot, lotNo })} />
        <ManageField label="Ağırlık" value={lot.weight} onChange={(weight) => setLot({ ...lot, weight })} />
        <ManageField label="Menşei" value={lot.origin} onChange={(origin) => setLot({ ...lot, origin })} />
      </RecordCard>

      <Text style={manageStyles.group}>Tarihli yayınlar</Text>
      {editing === 'yeni' ? (
        <RecordCard
          title="Yeni tarihli yayın"
          editing
          confirming={false}
          error={error}
          busy={busy}
          onEdit={() => undefined}
          onClose={() => setEditing(null)}
          onSave={() => saveUpcoming(null)}>
          {form(null, 'Başlangıç fiyatı (TL)', true)}
        </RecordCard>
      ) : (
        <View style={manageStyles.bar}>
          <ActionButton
            label="Tarihli yayın ekle"
            strong
            onPress={() => open('yeni', { name: '', when: whenInput(Date.now() + 24 * 3600000), amount: '' })}
          />
        </View>
      )}
      {shows.map((show) => (
        <RecordCard
          key={show.id}
          title={show.name}
          meta={`${show.startsAt ? formatWhen(show.startsAt) : 'Tarihsiz taslak, üyeler görmüyor'} · açılış ${formatBid(show.opening)}`}
          {...card('yayin', show)}
          onEdit={() => open(show.id, {
              name: show.name,
              when: whenInput(show.startsAt),
              amount: String(show.opening),
              about: show.about,
            })}
          onSave={() => saveUpcoming(show.id)}>
          {form(show, 'Başlangıç fiyatı (TL)', true)}
        </RecordCard>
      ))}
      {removed.shows.map((item) => (
        <RemovedRow
          key={item.id}
          name={item.name}
          onRestore={() => void run(() => setActive('yayin', item.id, true))}
        />
      ))}

      <Text style={manageStyles.group}>Canlı mezat satışları</Text>
      <Text style={manageStyles.empty}>Yayında “Satıldı” dediğin her ürün buraya kendiliğinden eklenir.</Text>
      {history.map((item) => (
        <RecordCard
          key={item.id}
          title={item.name}
          meta={`${formatWhen(item.soldAt)} · ${formatBid(item.price)}`}
          {...card('satis', item)}
          onEdit={() => open(item.id, { name: item.name, when: whenInput(item.soldAt), amount: String(item.price) })}
          onSave={() => savePast(item.id)}>
          {form(item, 'Satış tutarı (TL)', false)}
        </RecordCard>
      ))}
      {removed.history.map((item) => (
        <RemovedRow
          key={item.id}
          name={item.name}
          onRestore={() => void run(() => setActive('satis', item.id, true))}
        />
      ))}
      {error && !editing && !confirming ? <Text style={manageStyles.error}>{error}</Text> : null}
    </>
  );
}
