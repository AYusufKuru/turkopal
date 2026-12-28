import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import {
  ActionButton,
  ChoiceField,
  ImageField,
  ManageField,
  manageStyles,
  RecordCard,
  RemovedRow,
  saveWithImage,
  wholeAmount,
} from '@/components/admin/bits';
import { formatBid, lotCategories, type AuctionCategory, type LotStatus } from '@/data/auctions';
import {
  cancelLot,
  cancelLotBid,
  listAdminLots,
  saveLot,
  setLotActive,
  type AdminLot,
} from '@/lib/adminLots';
import type { PickedImage } from '@/lib/catalogImage';
import { formatWhen, parseWhen, whenInput } from '@/lib/when';
import { useAuctionStore } from '@/store/auctions';
import { colors, fonts } from '@/theme/tokens';

type Draft = {
  lotNo: string;
  name: string;
  weight: string;
  category: AuctionCategory | '';
  description: string;
  opening: string;
  minRaise: string;
  starts: string;
  ends: string;
};

const statusLabels: Record<LotStatus, string> = {
  taslak: 'Taslak, üyeler görmüyor',
  acik: 'Yayında',
  satildi: 'Satıldı',
  satilmadi: 'Teklif gelmedi',
  iptal: 'İptal edildi',
};

const groups: { title: string; has: (lot: AdminLot) => boolean }[] = [
  { title: 'Yayındaki mezatlar', has: (lot) => lot.status === 'acik' },
  { title: 'Taslaklar', has: (lot) => lot.status === 'taslak' },
  { title: 'Biten mezatlar', has: (lot) => lot.status !== 'acik' && lot.status !== 'taslak' },
];

function blankDraft(): Draft {
  const start = Date.now();
  return {
    lotNo: '',
    name: '',
    weight: '',
    category: '',
    description: '',
    opening: '',
    minRaise: '101',
    starts: whenInput(start),
    ends: whenInput(start + 24 * 3600000),
  };
}

function draftOf(lot: AdminLot): Draft {
  const empty = blankDraft();
  return {
    lotNo: lot.lotNo,
    name: lot.name,
    weight: lot.weight,
    category: lot.category,
    description: lot.description,
    opening: String(lot.opening),
    minRaise: String(lot.minRaise),
    starts: lot.scheduled ? whenInput(lot.startsAt) : empty.starts,
    ends: lot.scheduled ? whenInput(lot.endsAt) : empty.ends,
  };
}

export function LotsPanel() {
  const [lots, setLots] = useState<AdminLot[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [image, setImage] = useState<PickedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const result = await listAdminLots();
    if (result.message) {
      setError(result.message);
    }
    setLots((current) => (result.message ? (current ?? []) : result.lots));
    void useAuctionStore.getState().refreshLots();
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const change = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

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
    if (!message) {
      setEditing(null);
      setConfirming(null);
    }
    setError(message);
    await reload();
    setBusy(false);
  };

  const save = (lot: AdminLot | null, publish: boolean) => {
    const startsAt = parseWhen(draft.starts);
    const endsAt = parseWhen(draft.ends);
    if (draft.category === '') {
      setError('Kategori seç.');
      return;
    }
    if ((draft.starts.trim() && startsAt == null) || (draft.ends.trim() && endsAt == null)) {
      setError('Zamanı 25.12.2026 20:30 biçiminde yaz.');
      return;
    }
    const category = draft.category;
    void run(() =>
      saveWithImage(image, (imagePath) =>
        saveLot(lot?.id ?? null, {
          lotNo: draft.lotNo,
          name: draft.name,
          weight: draft.weight,
          description: draft.description,
          category,
          opening: wholeAmount(draft.opening),
          minRaise: wholeAmount(draft.minRaise),
          startsAt,
          endsAt,
          publish,
          imagePath,
        }),
      ),
    );
  };

  const form = (lot: AdminLot | null) => (
    <View>
      <ImageField current={lot?.image ?? null} picked={image} onPick={setImage} />
      <ManageField label="Ad" value={draft.name} onChange={(name) => change({ name })} />
      <ManageField label="Lot no" value={draft.lotNo} onChange={(lotNo) => change({ lotNo })} />
      <ManageField label="Ağırlık" value={draft.weight} onChange={(weight) => change({ weight })} />
      <ChoiceField
        label="Kategori"
        choices={lotCategories}
        value={draft.category}
        onChange={(category) => change({ category })}
      />
      <ManageField
        label="Açıklama"
        value={draft.description}
        onChange={(description) => change({ description })}
        multiline
      />
      <ManageField
        label="Açılış fiyatı (TL)"
        value={draft.opening}
        onChange={(opening) => change({ opening })}
        keyboard="number-pad"
      />
      <ManageField
        label="En az artış (TL)"
        value={draft.minRaise}
        onChange={(minRaise) => change({ minRaise })}
        keyboard="number-pad"
      />
      <ManageField
        label="Başlangıç (gün.ay.yıl saat:dakika)"
        value={draft.starts}
        onChange={(starts) => change({ starts })}
        placeholder="25.12.2026 20:30"
      />
      <ManageField
        label="Bitiş (gün.ay.yıl saat:dakika)"
        value={draft.ends}
        onChange={(ends) => change({ ends })}
        placeholder="26.12.2026 20:30"
      />
      {lot?.status === 'acik' ? null : (
        <View style={styles.publish}>
          <ActionButton label="Kaydet ve yayınla" strong onPress={() => save(lot, true)} disabled={busy} />
        </View>
      )}
    </View>
  );

  if (!lots) {
    return <ActivityIndicator color={colors.primary} />;
  }

  const shown = lots.filter((lot) => lot.active);
  const hidden = lots.filter((lot) => !lot.active);

  return (
    <>
      <Text style={manageStyles.empty}>
        Taslak lotu yalnız sen görürsün. Zamanını girip “Kaydet ve yayınla” dersen üyeler teklif verebilir. Süre
        bitince en yüksek teklif sahibine sipariş kendiliğinden açılır.
      </Text>
      {editing === 'yeni' ? (
        <RecordCard
          title="Yeni mezat"
          editing
          confirming={false}
          error={error}
          busy={busy}
          onEdit={() => undefined}
          onClose={() => setEditing(null)}
          onSave={() => save(null, false)}>
          {form(null)}
        </RecordCard>
      ) : (
        <View style={[manageStyles.bar, styles.publish]}>
          <ActionButton label="Yeni mezat ekle" strong onPress={() => open('yeni', blankDraft())} />
          <ActionButton label="Yenile" onPress={() => void reload()} />
        </View>
      )}
      {error && !editing && !confirming ? <Text style={manageStyles.error}>{error}</Text> : null}
      {groups.map((group) => {
        const rows = shown.filter(group.has);
        return rows.length === 0 ? null : (
          <View key={group.title}>
            <Text style={manageStyles.group}>{group.title}</Text>
            {rows.map((lot) => {
              const live = lot.status === 'acik';
              const draftLot = lot.status === 'taslak';
              return (
                <RecordCard
                  key={lot.id}
                  title={lot.name}
                  meta={[
                    `Lot ${lot.lotNo} · ${lot.weight} · açılış ${formatBid(lot.opening)}`,
                    lot.scheduled ? `${formatWhen(lot.startsAt)} – ${formatWhen(lot.endsAt)}` : 'Zamanı girilmedi',
                    `${statusLabels[lot.status]}${lot.bidCount > 0 ? ` · ${lot.bidCount} teklif · ${formatBid(lot.price)}` : ''}`,
                    lot.orderId ? `Sipariş ${lot.orderId}` : '',
                  ]
                    .filter(Boolean)
                    .join('\n')}
                  editing={editing === lot.id}
                  confirming={confirming === lot.id}
                  error={editing === lot.id || confirming === lot.id ? error : null}
                  busy={busy && (editing === lot.id || confirming === lot.id)}
                  canEdit={live || draftLot}
                  askLabel={live ? 'Mezatı iptal et' : 'Sil'}
                  confirmLabel={live ? 'İptal edilsin' : 'Silinsin'}
                  onEdit={() => open(lot.id, draftOf(lot))}
                  onClose={() => setEditing(null)}
                  onSave={() => save(lot, live)}
                  onAsk={() => {
                    setEditing(null);
                    setError(null);
                    setConfirming(lot.id);
                  }}
                  onConfirm={() => void run(() => (live ? cancelLot(lot.id) : setLotActive(lot.id, false)))}
                  onCancelAsk={() => setConfirming(null)}
                  extra={
                    lot.bids.length > 0 ? (
                      <View style={styles.bids}>
                        {lot.bids.map((bid) => (
                          <View key={bid.id} style={styles.bid}>
                            <Text style={[styles.bidText, bid.cancelled && styles.undone]}>
                              {formatBid(bid.amount)} · {bid.name} · {formatWhen(bid.at)}
                            </Text>
                            {live && !bid.cancelled ? (
                              confirming === `teklif:${bid.id}` ? (
                                <ActionButton
                                  label="Teklif geri alınsın"
                                  strong
                                  disabled={busy}
                                  onPress={() => void run(() => cancelLotBid(bid.id))}
                                />
                              ) : (
                                <ActionButton
                                  label="Geri al"
                                  onPress={() => {
                                    setError(null);
                                    setConfirming(`teklif:${bid.id}`);
                                  }}
                                />
                              )
                            ) : null}
                          </View>
                        ))}
                      </View>
                    ) : undefined
                  }>
                  {form(lot)}
                </RecordCard>
              );
            })}
          </View>
        );
      })}
      {hidden.length > 0 ? <Text style={manageStyles.group}>Silinen lotlar</Text> : null}
      {hidden.map((lot) => (
        <RemovedRow key={lot.id} name={lot.name} onRestore={() => void run(() => setLotActive(lot.id, true))} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  publish: {
    marginTop: 12,
    flexDirection: 'row',
  },
  bids: {
    marginTop: 10,
    gap: 6,
  },
  bid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bidText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.text,
  },
  undone: {
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
});
