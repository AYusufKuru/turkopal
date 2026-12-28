import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatPrice, isKgProduct, isSoldOut, type Product } from '@/data/products';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

type Props = {
  product: Product;
};

export function ProductCard({ product }: Props) {
  const router = useRouter();
  const favorite = useShopStore((state) => state.favorites.includes(product.id));
  const toggleFavorite = useShopStore((state) => state.toggleFavorite);
  const addToCart = useShopStore((state) => state.addToCart);
  const soldOut = isSoldOut(product);
  const [added, setAdded] = useState(false);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push({ pathname: '/urun/[id]', params: { id: product.id } })}
      accessibilityRole="button"
      accessibilityLabel={product.name}>
      <View style={styles.photo}>
        <Image source={product.image} style={styles.image} resizeMode="cover" />
        {product.collection === 'tasarim' ? (
          <View style={styles.badge}>
            <Ionicons name="star" size={11} color={colors.white} />
            <Text style={styles.badgeText}>Özel Tasarım</Text>
          </View>
        ) : null}
        {soldOut ? (
          <View style={styles.sold}>
            <Text style={styles.soldText}>Tükendi</Text>
          </View>
        ) : null}
        <Pressable
          style={styles.heart}
          hitSlop={6}
          onPress={() => toggleFavorite(product.id)}
          accessibilityLabel={favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
          accessibilityRole="button">
          <Ionicons
            name={favorite ? 'heart' : 'heart-outline'}
            size={20}
            color={favorite ? colors.primary : colors.text}
          />
        </Pressable>
      </View>
      <Text style={styles.name} numberOfLines={2}>
        {product.name}
      </Text>
      <Text style={styles.subtitle} numberOfLines={1}>
        {product.subtitle}
      </Text>
      <View style={styles.footer}>
        <Text style={styles.price}>
          {formatPrice(product.price)}
          {isKgProduct(product) ? ' / kg' : ''}
        </Text>
        <Pressable
          style={[styles.cart, soldOut && styles.cartOff]}
          disabled={soldOut}
          hitSlop={6}
          onPress={(event) => {
            event.stopPropagation();
            addToCart(product.id, product.options?.[0]?.id);
            setAdded(true);
            setTimeout(() => setAdded(false), 1600);
          }}
          accessibilityRole="button"
          accessibilityLabel={soldOut ? 'Tükendi' : added ? 'Sepete eklendi' : 'Sepete ekle'}>
          <Ionicons name={added ? 'checkmark' : 'cart'} size={16} color={colors.white} />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  photo: {
    height: 132,
    backgroundColor: '#EFE8E4',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    top: 8,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    color: colors.white,
  },
  heart: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    marginTop: 10,
    marginHorizontal: 10,
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 18,
    color: colors.text,
    minHeight: 36,
  },
  subtitle: {
    marginTop: 2,
    marginHorizontal: 10,
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  footer: {
    marginTop: 8,
    marginBottom: 10,
    marginHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  price: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.primary,
  },
  cart: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartOff: {
    opacity: 0.35,
  },
  sold: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 5,
    alignItems: 'center',
    backgroundColor: 'rgba(28,20,22,0.78)',
  },
  soldText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.white,
  },
});
