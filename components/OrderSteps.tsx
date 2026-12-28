import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import type { ComponentProps } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { orderSteps, statusLabel, type BagOrder, type OrderStatus } from '@/lib/account';
import { stepIndex, stepTime, trackingUrl } from '@/lib/cargo';
import { formatWhen } from '@/lib/when';
import { useToastStore } from '@/store/toast';
import { colors, fonts } from '@/theme/tokens';

type IonName = ComponentProps<typeof Ionicons>['name'];

const icons: Record<OrderStatus, IonName> = {
  Hazırlanıyor: 'construct-outline',
  Hazır: 'cube-outline',
  'Kargoya verildi': 'car-outline',
  'Teslim edildi': 'home-outline',
  'İptal edildi': 'close',
  'İade edildi': 'return-down-back-outline',
};

const notes: Partial<Record<OrderStatus, string>> = {
  Hazırlanıyor: 'Siparişin alındı, hazırlanıyor.',
  Hazır: 'Paketin hazır, kargoya verilmeyi bekliyor.',
  'Kargoya verildi': 'Paketin yolda.',
  'Teslim edildi': 'Paketin teslim edildi.',
};

// Müşterinin gördüğü sipariş yolculuğu: hangi adım bitti, ne zaman bitti, sırada ne var.
export function OrderSteps({ order }: { order: BagOrder }) {
  const cancelled = order.status === 'İptal edildi';
  const reached = stepIndex(order.status);
  const steps: OrderStatus[] = cancelled
    ? [...orderSteps.filter((item) => order.history?.some((row) => row.status === item)), 'İptal edildi']
    : order.status === 'İade edildi'
      ? [...orderSteps, 'İade edildi']
      : [...orderSteps];

  return (
    <View style={styles.box} accessibilityLabel={`Sipariş durumu: ${statusLabel(order.status)}`}>
      {steps.map((status, index) => {
        const current = status === order.status;
        const done = cancelled || order.status === 'İade edildi' || index <= reached;
        const at = done ? stepTime(order, status) : null;
        const last = index === steps.length - 1;
        return (
          <View key={status} style={styles.step}>
            <View style={styles.rail}>
              <View style={[styles.dot, done && styles.dotDone, current && styles.dotNow]}>
                <Ionicons
                  name={done && !current ? 'checkmark' : icons[status]}
                  size={15}
                  color={done ? colors.white : colors.muted}
                />
              </View>
              {last ? null : <View style={[styles.line, (cancelled || index < reached) && styles.lineDone]} />}
            </View>
            <View style={[styles.copy, last && styles.copyLast]}>
              <Text style={[styles.label, !done && styles.labelLater, current && styles.labelNow]}>
                {statusLabel(status)}
              </Text>
              {at ? <Text style={styles.when}>{formatWhen(at)}</Text> : null}
              {current && notes[status] ? <Text style={styles.note}>{notes[status]}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function CargoCard({ order }: { order: BagOrder }) {
  const show = useToastStore((state) => state.show);
  const url = trackingUrl(order.carrier, order.trackingNo);
  if (!order.trackingNo) {
    return order.status === 'Kargoya verildi' && order.carrier ? (
      <View style={styles.box}>
        <Text style={styles.cargoLabel}>Kargo firması</Text>
        <Text style={styles.cargoCode}>{order.carrier}</Text>
      </View>
    ) : null;
  }
  return (
    <View style={styles.box}>
      <Text style={styles.cargoLabel}>Kargo takip{order.carrier ? ` · ${order.carrier}` : ''}</Text>
      <View style={styles.cargoRow}>
        <Text style={styles.cargoCode} selectable>
          {order.trackingNo}
        </Text>
        <Pressable
          style={styles.copyButton}
          onPress={() => {
            void Clipboard.setStringAsync(order.trackingNo ?? '').then(() => show('Takip numarası kopyalandı.'));
          }}
          accessibilityRole="button"
          accessibilityLabel="Takip numarasını kopyala">
          <Ionicons name="copy-outline" size={18} color={colors.primary} />
        </Pressable>
      </View>
      {url ? (
        <Pressable
          style={styles.track}
          onPress={() => {
            Linking.openURL(url).catch(() => show('Takip sayfası açılamadı.'));
          }}
          accessibilityRole="link">
          <Ionicons name="navigate-outline" size={16} color={colors.white} />
          <Text style={styles.trackText}>Kargom nerede?</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  step: {
    flexDirection: 'row',
    gap: 12,
  },
  rail: {
    alignItems: 'center',
  },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    borderColor: colors.primaryDark,
    backgroundColor: colors.primaryDark,
  },
  dotNow: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: colors.line,
  },
  lineDone: {
    backgroundColor: colors.primaryDark,
  },
  copy: {
    flex: 1,
    minHeight: 52,
    paddingTop: 4,
    paddingBottom: 12,
  },
  copyLast: {
    minHeight: 30,
    paddingBottom: 0,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  labelNow: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  labelLater: {
    fontFamily: fonts.medium,
    color: colors.muted,
  },
  when: {
    marginTop: 1,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  note: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
  cargoLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
  },
  cargoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cargoCode: {
    flexShrink: 1,
    marginTop: 2,
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  copyButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    marginTop: 8,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  trackText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.white,
  },
});
