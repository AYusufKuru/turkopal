import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionButton, ManageField, manageStyles, RecordCard } from '@/components/admin/bits';
import { formatPrice } from '@/data/products';
import { orderSteps, statusLabel, type BagOrder, type OrderStatus } from '@/lib/account';
import { carrierNames, stepIndex, stepTime } from '@/lib/cargo';
import {
  answerOrderRequest,
  deleteManagedOrder,
  updateManagedAddress,
  updateOrderStatus,
  type ManagedOrder,
} from '@/lib/orders';
import { formatWhen } from '@/lib/when';
import { useSettingsStore } from '@/store/settings';
import { colors, fonts } from '@/theme/tokens';

const filters: { id: string; label: string; has: (order: BagOrder) => boolean }[] = [
  { id: 'tumu', label: 'Tümü', has: () => true },
  { id: 'hazirlaniyor', label: 'Hazırlanıyor', has: (order) => order.status === 'Hazırlanıyor' },
  { id: 'hazir', label: 'Hazır', has: (order) => order.status === 'Hazır' },
  { id: 'yolda', label: 'Yola çıktı', has: (order) => order.status === 'Kargoya verildi' },
  { id: 'teslim', label: 'Teslim edildi', has: (order) => order.status === 'Teslim edildi' },
  {
    id: 'iptal',
    label: 'İptal ve iade',
    has: (order) => order.status === 'İptal edildi' || order.status === 'İade edildi' || order.request?.status === 'bekliyor',
  },
];

const sources = { magaza: 'Mağaza', canli: 'Canlı mezat', sureli: 'Süreli mezat' };

export function OrdersPanel({
  orders,
  onReload,
}: {
  orders: ManagedOrder[];
  onReload: () => Promise<void>;
}) {
  const defaultCarrier = useSettingsStore((state) => state.shop.carrier);
  const [filter, setFilter] = useState('tumu');
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  // Geri dönüşü olmayan ya da ek bilgi isteyen durum değişikliği önce burada bekler.
  const [asking, setAsking] = useState<{ id: string; status: OrderStatus } | null>(null);
  const [address, setAddress] = useState('');
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (row: ManagedOrder, work: () => Promise<string | null>) => {
    if (busy) {
      return;
    }
    setBusy(row.order.id);
    const message = await work();
    setError(message ? { id: row.order.id, text: message } : null);
    if (!message) {
      setEditing(null);
      setConfirming(null);
      setAsking(null);
      setReply('');
      await onReload();
    }
    setBusy(null);
  };

  const choose = (row: ManagedOrder, status: OrderStatus) => {
    setError(null);
    if (status === 'Kargoya verildi' || status === 'İptal edildi' || status === 'İade edildi') {
      setCarrier(row.order.carrier || defaultCarrier);
      setTracking(row.order.trackingNo ?? '');
      setAsking({ id: row.order.id, status });
      return;
    }
    void run(row, () => updateOrderStatus(row.order.id, status));
  };

  if (orders.length === 0) {
    return <Text style={manageStyles.empty}>Henüz sipariş yok.</Text>;
  }

  // Cevap bekleyen talepler en üstte durur.
  const chosen = filters.find((item) => item.id === filter) ?? filters[0];
  const sorted = orders.filter((row) => chosen.has(row.order)).sort(
    (a, b) => Number(b.order.request?.status === 'bekliyor') - Number(a.order.request?.status === 'bekliyor'),
  );

  return (
    <>
      <View style={styles.filters}>
        {filters.map((item) => {
          const selected = item.id === chosen.id;
          const count = orders.filter((row) => item.has(row.order)).length;
          return (
            <Pressable
              key={item.id}
              style={[styles.filter, selected && styles.filterOn]}
              onPress={() => setFilter(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}>
              <Text style={[styles.filterText, selected && styles.filterTextOn]}>
                {item.label} ({count})
              </Text>
            </Pressable>
          );
        })}
      </View>
      {sorted.length === 0 ? <Text style={manageStyles.empty}>Bu durumda sipariş yok.</Text> : null}
      {sorted.map((row) => {
        const { order } = row;
        const request = order.request;
        const waiting = request?.status === 'bekliyor';
        const cancelled = order.status === 'İptal edildi';
        const closed = cancelled || order.status === 'İade edildi';
        const reached = stepIndex(order.status);
        const next = closed ? undefined : orderSteps[reached + 1];
        const previous = closed ? undefined : orderSteps[reached - 1];
        const shipped = order.status === 'Kargoya verildi' || order.status === 'Teslim edildi';
        return (
          <RecordCard
            key={order.id}
            title={order.id}
            meta={`${sources[order.source ?? 'magaza']} · ${row.customer} · ${formatPrice(order.total)}\n${formatWhen(order.createdAt)}\n${order.address}`}
            editing={editing === order.id}
            confirming={confirming === order.id}
            busy={busy === order.id}
            error={error?.id === order.id ? error.text : null}
            onEdit={() => {
              setConfirming(null);
              setEditing(order.id);
              setAddress(order.address);
              setError(null);
            }}
            onClose={() => setEditing(null)}
            onSave={() => void run(row, () => updateManagedAddress(row, address))}
            onAsk={() => {
              setEditing(null);
              setError(null);
              setConfirming(order.id);
            }}
            onConfirm={() => void run(row, () => deleteManagedOrder(row))}
            onCancelAsk={() => setConfirming(null)}
            extra={
              <>
                {order.lines.map((line, index) => (
                  <Text key={`${order.id}-${index}`} style={styles.line}>
                    {line.qty > 1 ? `${line.qty}× ${line.title}` : line.title} · {formatPrice(line.price)}
                    {line.detail ? `\n${line.detail}` : ''}
                  </Text>
                ))}
                {order.shipping ? <Text style={styles.line}>Kargo · {formatPrice(order.shipping)}</Text> : null}
                {order.invoice?.kind === 'kurumsal' ? (
                  <Text style={styles.line}>
                    Kurumsal fatura: {order.invoice.company} · {order.invoice.taxOffice} · {order.invoice.taxNumber}
                  </Text>
                ) : null}
                {order.trackingNo ? (
                  <Text style={styles.line} selectable>
                    Takip: {order.carrier} {order.trackingNo}
                  </Text>
                ) : null}

                {request ? (
                  <View style={[styles.request, waiting && styles.requestOpen]}>
                    <Text style={styles.requestTitle}>
                      {request.kind === 'iptal' ? 'İptal talebi' : 'İade talebi'} · {request.status}
                    </Text>
                    {request.note ? <Text style={styles.line}>{request.note}</Text> : null}
                    {request.reply ? <Text style={styles.line}>Cevabın: {request.reply}</Text> : null}
                    {waiting ? (
                      <>
                        <ManageField
                          label="Müşteriye cevap"
                          value={reply}
                          onChange={setReply}
                          multiline
                          placeholder={request.kind === 'iade' ? 'Ürünü nasıl geri göndereceğini yaz' : ''}
                        />
                        <View style={styles.row}>
                          <ActionButton
                            label="Onayla"
                            strong
                            onPress={() => void run(row, () => answerOrderRequest(order.id, true, reply))}
                          />
                          <ActionButton
                            label="Reddet"
                            onPress={() => {
                              if (reply.trim().length < 5) {
                                setError({ id: order.id, text: 'Reddederken müşteriye sebebini yaz.' });
                                return;
                              }
                              void run(row, () => answerOrderRequest(order.id, false, reply));
                            }}
                          />
                        </View>
                      </>
                    ) : null}
                  </View>
                ) : null}

                <View style={styles.steps}>
                  {cancelled
                    ? null
                    : orderSteps.map((step, index) => {
                        const at = index <= reached ? stepTime(order, step) : null;
                        return (
                          <View key={step} style={styles.step}>
                            <View style={[styles.bar, index <= reached && styles.barDone]} />
                            <Text style={[styles.stepText, index === reached && styles.stepNow]}>{statusLabel(step)}</Text>
                            {at ? <Text style={styles.stepWhen}>{formatWhen(at)}</Text> : null}
                          </View>
                        );
                      })}
                </View>
                {closed ? <Text style={styles.requestTitle}>{order.status}</Text> : null}
                {asking?.id === order.id ? null : (
                  <>
                    {next ? (
                      <Pressable
                        style={[styles.next, busy === order.id && styles.nextBusy]}
                        disabled={busy === order.id}
                        onPress={() => choose(row, next)}
                        accessibilityRole="button">
                        <Text style={styles.nextText}>{statusLabel(next)} olarak işaretle</Text>
                      </Pressable>
                    ) : null}
                    <View style={styles.row}>
                      {previous ? (
                        <ActionButton
                          label={`Geri al: ${statusLabel(previous)}`}
                          disabled={busy === order.id}
                          onPress={() => void run(row, () => updateOrderStatus(order.id, previous))}
                        />
                      ) : null}
                      {shipped ? (
                        <>
                          {order.status === 'Kargoya verildi' ? (
                            <ActionButton label="Takip bilgisini düzelt" onPress={() => choose(row, 'Kargoya verildi')} />
                          ) : null}
                          <ActionButton label="İade edildi" onPress={() => choose(row, 'İade edildi')} />
                        </>
                      ) : closed ? null : (
                        <ActionButton label="Siparişi iptal et" onPress={() => choose(row, 'İptal edildi')} />
                      )}
                    </View>
                  </>
                )}
                {asking?.id === order.id && asking.status === 'Kargoya verildi' ? (
                  <View>
                    <Text style={styles.line}>Kargo firmasını seç, takip numarasını yaz. Müşteri kargosunu bununla izler.</Text>
                    <View style={styles.row}>
                      {carrierNames.map((name) => (
                        <ActionButton key={name} label={name} strong={carrier === name} onPress={() => setCarrier(name)} />
                      ))}
                    </View>
                    <ManageField label="Kargo firması (listede yoksa yaz)" value={carrier} onChange={setCarrier} />
                    <ManageField label="Takip numarası" value={tracking} onChange={setTracking} />
                    <View style={styles.row}>
                      <ActionButton
                        label={order.status === 'Kargoya verildi' ? 'Takip bilgisini kaydet' : 'Yola çıktı olarak kaydet'}
                        strong
                        onPress={() => void run(row, () => updateOrderStatus(order.id, asking.status, carrier, tracking))}
                      />
                      <ActionButton label="Vazgeç" onPress={() => setAsking(null)} />
                    </View>
                  </View>
                ) : null}
                {asking?.id === order.id && asking.status === 'İade edildi' ? (
                  <View>
                    <Text style={styles.line}>Ürün sana geri ulaştıysa onayla. Stok kendiliğinden artmaz.</Text>
                    <View style={styles.row}>
                      <ActionButton
                        label="İade edildi olarak kaydet"
                        strong
                        onPress={() => void run(row, () => updateOrderStatus(order.id, asking.status))}
                      />
                      <ActionButton label="Vazgeç" onPress={() => setAsking(null)} />
                    </View>
                  </View>
                ) : null}
                {asking?.id === order.id && asking.status === 'İptal edildi' ? (
                  <View>
                    <Text style={styles.line}>İptal edilen sipariş yeniden açılamaz, stok geri eklenir.</Text>
                    <View style={styles.row}>
                      <ActionButton
                        label="Sipariş iptal edilsin"
                        strong
                        onPress={() => void run(row, () => updateOrderStatus(order.id, asking.status))}
                      />
                      <ActionButton label="Vazgeç" onPress={() => setAsking(null)} />
                    </View>
                  </View>
                ) : null}
              </>
            }>
            <ManageField label="Adres" value={address} onChange={setAddress} multiline />
          </RecordCard>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  filter: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  filterOn: {
    borderColor: colors.primary,
    backgroundColor: '#FDE8EC',
  },
  filterText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.text,
  },
  filterTextOn: {
    color: colors.primary,
  },
  steps: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 4,
  },
  step: {
    flex: 1,
  },
  bar: {
    height: 4,
    borderRadius: 2,
    marginBottom: 5,
    backgroundColor: colors.line,
  },
  barDone: {
    backgroundColor: colors.primary,
  },
  stepText: {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
  },
  stepNow: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  stepWhen: {
    marginTop: 1,
    fontFamily: fonts.regular,
    fontSize: 10,
    lineHeight: 13,
    color: colors.muted,
  },
  next: {
    marginTop: 12,
    minHeight: 46,
    borderRadius: 23,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  nextBusy: {
    opacity: 0.5,
  },
  nextText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.white,
  },
  row: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  line: {
    marginTop: 6,
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  request: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  requestOpen: {
    borderColor: colors.primary,
    backgroundColor: '#FFF4F5',
  },
  requestTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
});
