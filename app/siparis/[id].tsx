import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { OrderRequest } from '@/components/OrderRequest';
import { OverlayFrame } from '@/components/OverlayFrame';
import { CargoCard, OrderSteps } from '@/components/OrderSteps';
import { formatPrice } from '@/data/products';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = Array.isArray(id) ? id[0] : id;
  const order = useShopStore((state) => state.orders.find((item) => item.id === orderId));

  const refreshOrders = useShopStore((state) => state.refreshOrders);

  // Ekran açıkken durum değişirse kendiliğinden görünür.
  useEffect(() => {
    void refreshOrders();
    const timer = setInterval(() => void refreshOrders(), 30000);
    return () => clearInterval(timer);
  }, [refreshOrders, orderId]);

  if (!order) {
    return (
      <OverlayFrame>
        <View style={styles.missing}>
          <Text style={styles.missingText}>Sipariş bulunamadı.</Text>
        </View>
      </OverlayFrame>
    );
  }

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>Sipariş</Text>
        <Text style={styles.title}>{order.id}</Text>
        <Text style={styles.date}>
          {new Date(order.createdAt).toLocaleString('tr-TR', {
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
        <OrderSteps order={order} />
        <CargoCard order={order} />
        <Text style={styles.section}>Ürünler</Text>

        {order.lines.map((line, index) => (
          <View key={index} style={styles.line}>
            <View style={styles.info}>
              <Text style={styles.lineTitle}>
                {line.qty > 1 ? `${line.qty}× ${line.title}` : line.title}
              </Text>
              <Text style={styles.detail}>{line.detail}</Text>
            </View>
            <Text style={styles.linePrice}>{formatPrice(line.price)}</Text>
          </View>
        ))}

        <Text style={styles.section}>Teslimat</Text>
        <Text style={styles.address}>{order.address}</Text>
        <Text style={styles.section}>Fatura</Text>
        {order.invoice?.kind === 'kurumsal' ? (
          <Text style={styles.address}>
            Kurumsal{'\n'}
            {order.invoice.company}
            {'\n'}
            {order.invoice.taxOffice} · {order.invoice.taxNumber}
            {'\n'}
            {order.invoice.address}
          </Text>
        ) : (
          <Text style={styles.address}>Bireysel</Text>
        )}
        <Text style={styles.section}>Ödeme</Text>
        <Text style={styles.address}>Kapıda ödeme</Text>

        {order.shipping ? (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Kargo</Text>
            <Text style={styles.linePrice}>{formatPrice(order.shipping)}</Text>
          </View>
        ) : null}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Toplam</Text>
          <Text style={styles.total}>{formatPrice(order.total)}</Text>
        </View>
        <OrderRequest key={order.id} order={order} />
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
  kicker: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primary,
  },
  title: {
    marginTop: 4,
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
  },
  date: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  line: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    marginTop: 8,
  },
  info: {
    flex: 1,
  },
  lineTitle: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  detail: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  linePrice: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  section: {
    marginTop: 18,
    marginBottom: 4,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  address: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  totalRow: {
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.muted,
  },
  total: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.primary,
  },
});
