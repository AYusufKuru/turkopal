import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatPrice } from '@/data/products';
import { orderSteps, statusLabel } from '@/lib/account';
import { stepIndex } from '@/lib/cargo';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

export default function SiparislerimScreen() {
  const router = useRouter();
  const orders = useShopStore((state) => state.orders);
  const refreshOrders = useShopStore((state) => state.refreshOrders);

  useFocusEffect(
    useCallback(() => {
      void refreshOrders();
    }, [refreshOrders]),
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Siparişlerim</Text>
      {orders.length === 0 ? (
        <Text style={styles.empty}>Henüz siparişin yok. Sepetini tamamladığında burada görünür.</Text>
      ) : (
        orders.map((order) => (
          <Pressable
            key={order.id}
            style={styles.card}
            onPress={() => router.push({ pathname: '/siparis/[id]', params: { id: order.id } })}
            accessibilityRole="button">
            <View style={styles.head}>
              <Text style={styles.id}>{order.id}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{statusLabel(order.status)}</Text>
              </View>
            </View>
            <Text style={styles.date}>
              {new Date(order.createdAt).toLocaleString('tr-TR', {
                day: 'numeric',
                month: 'long',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
            {order.status === 'İptal edildi' ? null : (
              <View style={styles.progress}>
                {orderSteps.map((step, index) => (
                  <View key={step} style={[styles.part, index <= stepIndex(order.status) && styles.partDone]} />
                ))}
              </View>
            )}
            {order.lines.map((line, index) => (
              <View key={index} style={styles.line}>
                <Text style={styles.lineTitle} numberOfLines={1}>
                  {line.qty > 1 ? `${line.qty}× ${line.title}` : line.title}
                </Text>
                <Text style={styles.linePrice}>{formatPrice(line.price)}</Text>
              </View>
            ))}
            <Text style={styles.address}>{order.address}</Text>
            <Text style={styles.follow}>{order.trackingNo ? 'Kargoyu takip et' : 'Siparişi takip et'} ›</Text>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Toplam</Text>
              <Text style={styles.total}>{formatPrice(order.total)}</Text>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 12,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  id: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  badge: {
    backgroundColor: '#FDE8EC',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.primary,
  },
  progress: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 8,
  },
  part: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
  partDone: {
    backgroundColor: colors.primary,
  },
  follow: {
    marginTop: 8,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.primary,
  },
  date: {
    marginTop: 4,
    marginBottom: 8,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  lineTitle: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.text,
  },
  linePrice: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  address: {
    marginTop: 8,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  totalRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.muted,
  },
  total: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.primary,
  },
});
