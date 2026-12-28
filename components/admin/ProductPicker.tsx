import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionButton, ManageField, manageStyles } from '@/components/admin/bits';
import { formatPrice, type Product } from '@/data/products';
import { useDirectoryStore } from '@/store/directory';
import { colors, fonts } from '@/theme/tokens';

const shownAtOnce = 20;

// Mağazadaki ürünlerden birini seçtirir.
export function ProductPicker({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (product: Product | null) => void;
}) {
  const products = useDirectoryStore((state) => state.products);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const chosen = products.find((item) => item.id === value);
  const wanted = query.trim().toLocaleLowerCase('tr');
  const found = products.filter((item) => item.name.toLocaleLowerCase('tr').includes(wanted));

  return (
    <View style={styles.field}>
      <Text style={styles.label}>Mağazadan ürün (isteğe bağlı)</Text>
      {chosen ? <Line product={chosen} /> : null}
      <View style={styles.actions}>
        <ActionButton
          label={open ? 'Listeyi kapat' : chosen ? 'Başka ürün seç' : 'Ürün seç'}
          onPress={() => setOpen(!open)}
        />
        {chosen ? <ActionButton label="Ürünü kaldır" onPress={() => onChange(null)} /> : null}
      </View>
      {open ? (
        <View style={styles.list}>
          <ManageField label="Ürün ara" value={query} onChange={setQuery} />
          {found.length === 0 ? <Text style={manageStyles.empty}>Bu adla ürün yok.</Text> : null}
          {found.slice(0, shownAtOnce).map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                onChange(item);
                setOpen(false);
                setQuery('');
              }}
              accessibilityRole="button"
              accessibilityLabel={`${item.name} ürününü seç`}>
              <Line product={item} />
            </Pressable>
          ))}
          {found.length > shownAtOnce ? (
            <Text style={styles.more}>{found.length - shownAtOnce} ürün daha var, adını yazarak ara.</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Line({ product }: { product: Product }) {
  return (
    <View style={styles.line}>
      <Image source={product.image} style={styles.photo} resizeMode="cover" />
      <View style={styles.copy}>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>
        <Text style={styles.price}>Mağaza fiyatı {formatPrice(product.price)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    marginTop: 10,
  },
  label: {
    marginBottom: 6,
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.muted,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  list: {
    marginTop: 8,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  line: {
    minHeight: 56,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  photo: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.background,
  },
  copy: {
    flex: 1,
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  price: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  more: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
});
