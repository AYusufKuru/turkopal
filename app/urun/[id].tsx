import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { activeStoneOption, formatPrice, getProduct, isKgProduct, isSoldOut, maxOrderQty, minOrderQty, unitPrice } from '@/data/products';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const productId = Array.isArray(id) ? id[0] : id;
  const product = productId ? getProduct(productId) : undefined;
  const favorite = useShopStore((state) => (product ? state.favorites.includes(product.id) : false));
  const cart = useShopStore((state) => state.cart);
  const toggleFavorite = useShopStore((state) => state.toggleFavorite);
  const addToCart = useShopStore((state) => state.addToCart);
  const changeQty = useShopStore((state) => state.changeQty);
  const [added, setAdded] = useState(false);
  const [kilos, setKilos] = useState(10);
  const [optionId, setOptionId] = useState<string | undefined>(undefined);
  const selected = product ? activeStoneOption(product, optionId) : undefined;
  const chosenId = selected?.id;
  const qty = cart.find((line) => line.productId === product?.id && (line.optionId ?? '') === (chosenId ?? ''))?.qty ?? 0;
  const price = product ? unitPrice(product, chosenId) : 0;
  const kg = product ? isKgProduct(product) : false;
  const floor = product ? minOrderQty(product) : 1;
  const shownKg = Math.max(floor, qty > 0 ? qty : kilos);
  const lineTotal = shownKg * price;
  const soldOut = product ? isSoldOut(product) : false;

  if (!product) {
    return (
      <OverlayFrame>
        <View style={styles.missing}>
          <Text style={styles.missingText}>Ürün bulunamadı.</Text>
        </View>
      </OverlayFrame>
    );
  }

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.photo}>
          <Image source={product.image} style={styles.image} resizeMode="cover" />
          {product.collection === 'tasarim' ? (
            <View style={styles.badge}>
              <Ionicons name="star" size={12} color={colors.white} />
              <Text style={styles.badgeText}>Özel Tasarım</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.name}>{product.name}</Text>
        <Text style={styles.subtitle}>{product.subtitle}</Text>
        <Text style={styles.price}>{kg ? `${formatPrice(price)} / kg` : formatPrice(price)}</Text>
        {kg ? <Text style={styles.kgTotal}>{shownKg} kg · {formatPrice(lineTotal)}</Text> : null}
        <Text style={styles.description}>{product.description}</Text>
        {product.facts?.length ? (
          <View style={styles.facts}>
            {product.facts.map((fact) => (
              <View key={fact.label} style={styles.fact}>
                <Text style={styles.factLabel}>{fact.label}</Text>
                <Text style={styles.factValue}>{fact.value}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {product.options?.length ? (
          <View style={styles.options}>
            <Text style={styles.optionTitle}>Parça seç</Text>
            {product.options.map((option) => {
              const active = option.id === chosenId;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.option, active && styles.optionOn]}
                  onPress={() => setOptionId(option.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}>
                  <View style={styles.optionCopy}>
                    <Text style={[styles.optionLabel, active && styles.optionLabelOn]}>{option.label}</Text>
                    <Text style={styles.optionMeta}>
                      {option.size} · {option.weight}
                    </Text>
                  </View>
                  <Text style={[styles.optionPrice, active && styles.optionLabelOn]}>{formatPrice(option.price)}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            style={styles.favorite}
            onPress={() => toggleFavorite(product.id)}
            accessibilityLabel={favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            accessibilityRole="button">
            <Ionicons
              name={favorite ? 'heart' : 'heart-outline'}
              size={22}
              color={favorite ? colors.primary : colors.text}
            />
          </Pressable>
          <Pressable
            style={[styles.add, soldOut && styles.addOff]}
            disabled={soldOut}
            onPress={() => {
              addToCart(product.id, chosenId, kg ? shownKg : undefined);
              setAdded(true);
              setTimeout(() => setAdded(false), 1600);
            }}
            accessibilityRole="button">
            <Ionicons name={added ? 'checkmark' : 'cart'} size={18} color={colors.white} />
            <Text style={styles.addText}>{soldOut ? 'Tükendi' : added ? 'Eklendi' : 'Sepete Ekle'}</Text>
          </Pressable>
        </View>

        {!soldOut && product.stock != null && product.stock <= 5 && !kg ? (
          <Text style={styles.few}>Son {product.stock} ürün</Text>
        ) : null}

        {(kg && !soldOut) || qty > 0 ? (
          <View style={styles.qtyRow}>
            <Text style={styles.qtyLabel}>{kg ? 'Kilogram' : 'Sepette'}</Text>
            <View style={styles.stepper}>
              <Pressable
                style={styles.step}
                onPress={() => {
                  if (kg && qty === 0) {
                    setKilos((value) => Math.max(floor, value - 1));
                    return;
                  }
                  changeQty(product.id, -1, chosenId);
                }}
                accessibilityLabel="Azalt"
                accessibilityRole="button">
                <Ionicons name="remove" size={18} color={colors.text} />
              </Pressable>
              <Text style={styles.qty}>{kg ? `${shownKg} kg` : qty}</Text>
              <Pressable
                style={styles.step}
                onPress={() => {
                  if (kg && qty === 0) {
                    setKilos((value) => Math.min(maxOrderQty(product), value + 1));
                    return;
                  }
                  changeQty(product.id, 1, chosenId);
                }}
                accessibilityLabel="Artır"
                accessibilityRole="button">
                <Ionicons name="add" size={18} color={colors.text} />
              </Pressable>
            </View>
          </View>
        ) : null}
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
    backgroundColor: colors.background,
  },
  missingText: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.muted,
  },
  photo: {
    height: 280,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#EFE8E4',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.white,
  },
  name: {
    marginTop: 16,
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.text,
  },
  subtitle: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  kgTotal: {
    marginTop: 6,
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  price: {
    marginTop: 12,
    fontFamily: fonts.bold,
    fontSize: 26,
    color: colors.primary,
  },
  description: {
    marginTop: 14,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
  },
  facts: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 8,
  },
  fact: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  factLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.muted,
  },
  factValue: {
    marginTop: 3,
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.text,
  },
  options: {
    marginTop: 18,
    gap: 8,
  },
  optionTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  optionOn: {
    borderColor: colors.primary,
    backgroundColor: '#FDF2F3',
  },
  optionCopy: {
    flex: 1,
  },
  optionLabel: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  optionLabelOn: {
    color: colors.primary,
  },
  optionMeta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  optionPrice: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  actions: {
    marginTop: 22,
    flexDirection: 'row',
    gap: 10,
  },
  favorite: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addText: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.white,
  },
  qtyRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  qtyLabel: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.text,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  step: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qty: {
    minWidth: 20,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  addOff: {
    opacity: 0.45,
  },
  few: {
    marginTop: 10,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.primary,
  },
});
