import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type ScrollViewInstance,
} from 'react-native';

import { ProductCard } from '@/components/ProductCard';
import { type Collection, type Product } from '@/data/products';
import { useDirectoryStore } from '@/store/directory';
import { frameWidth } from '@/theme/layout';
import { colors, fonts } from '@/theme/tokens';

type Category = {
  id: string;
  label: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
};

type SortKey = 'featured' | 'priceAsc' | 'priceDesc' | 'name';
type PriceBand = 'all' | 'under100' | 'mid' | 'over300';

type Props = {
  title: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerImage: ImageSourcePropType;
  collection: Collection;
  categories: Category[];
  initialCategory?: string | null;
};

const sortOptions: { id: SortKey; label: string }[] = [
  { id: 'featured', label: 'Önerilen' },
  { id: 'priceAsc', label: 'Fiyat: artan' },
  { id: 'priceDesc', label: 'Fiyat: azalan' },
  { id: 'name', label: 'Ada göre' },
];

const priceOptions: { id: PriceBand; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'under100', label: '100 TL altı' },
  { id: 'mid', label: '100 – 300 TL' },
  { id: 'over300', label: '300 TL ve üzeri' },
];

export function CatalogScreen({
  title,
  bannerTitle,
  bannerSubtitle,
  bannerImage,
  collection,
  categories,
  initialCategory = null,
}: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const listTop = useRef(0);
  const pendingScroll = useRef(false);
  const [category, setCategory] = useState<string | null>(initialCategory);
  const [sort, setSort] = useState<SortKey>('featured');
  const [price, setPrice] = useState<PriceBand>('all');
  const [draftSort, setDraftSort] = useState<SortKey>('featured');
  const [draftCategory, setDraftCategory] = useState<string | null>(initialCategory);
  const [draftPrice, setDraftPrice] = useState<PriceBand>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const products = useDirectoryStore((state) => state.products);

  const scrollToCollection = () => {
    scrollRef.current?.scrollTo({ y: listTop.current, animated: true });
  };

  const openCollection = () => {
    if (category !== null) {
      pendingScroll.current = true;
      setCategory(null);
      return;
    }
    scrollToCollection();
  };

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  const openSheet = () => {
    setDraftSort(sort);
    setDraftCategory(category);
    setDraftPrice(price);
    setSheetOpen(true);
  };

  const applySheet = () => {
    setSort(draftSort);
    setCategory(draftCategory);
    setPrice(draftPrice);
    setSheetOpen(false);
  };

  const clearSheet = () => {
    setSort('featured');
    setCategory(null);
    setPrice('all');
    setSheetOpen(false);
  };

  const items = useMemo(() => {
    const filtered = products.filter(
      (product) =>
        product.collection === collection &&
        (category === null || product.category === category) &&
        matchesPrice(product.price, price),
    );
    return sortProducts(filtered, sort);
  }, [category, collection, price, products, sort]);

  useEffect(() => {
    if (!pendingScroll.current) {
      return;
    }
    pendingScroll.current = false;
    const frame = requestAnimationFrame(scrollToCollection);
    return () => cancelAnimationFrame(frame);
  }, [items]);

  return (
    <View style={styles.screen}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.banner}>
          <Image source={bannerImage} style={styles.bannerImage} resizeMode="cover" pointerEvents="none" />
          <LinearGradient
            colors={['rgba(28,6,12,0.94)', 'rgba(28,6,12,0.55)', 'rgba(28,6,12,0.05)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.bannerShade}
            pointerEvents="none"
          />
          <View style={styles.bannerCopy}>
            <Text style={styles.kicker}>TURKOPAL®</Text>
            <Text style={styles.bannerTitle}>{bannerTitle}</Text>
            <Text style={styles.bannerSubtitle}>{bannerSubtitle}</Text>
            <Pressable
              style={styles.cta}
              onPress={openCollection}
              accessibilityRole="button">
              <Text style={styles.ctaText}>Koleksiyonu İncele</Text>
              <Ionicons name="arrow-forward" size={14} color={colors.white} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          {categories.map((item) => {
            const selected = category === item.id;
            return (
              <Pressable
                key={item.id}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => setCategory(selected ? null : item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}>
                <MaterialCommunityIcons
                  name={item.icon}
                  size={22}
                  color={colors.primary}
                />
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]} numberOfLines={2}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.toolbar} onLayout={(event) => { listTop.current = event.nativeEvent.layout.y; }}>
          <Text style={styles.heading}>{title}</Text>
          <Pressable
            style={[styles.sortButton, (sort !== 'featured' || price !== 'all') && styles.sortButtonOn]}
            onPress={openSheet}
            accessibilityRole="button">
            <Ionicons name="swap-vertical" size={16} color={colors.text} />
            <Text style={styles.sortText}>Sırala & Filtrele</Text>
          </Pressable>
        </View>

        {items.length === 0 ? (
          <Text style={styles.empty}>
            {category !== null || price !== 'all' ? 'Bu filtreye uyan ürün yok.' : 'Bu kategoride henüz ürün yok.'}
          </Text>
        ) : (
          <View style={styles.grid}>
            {items.map((product) => (
              <View key={product.id} style={styles.cell}>
                <ProductCard product={product} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={sheetOpen} transparent animationType="fade" onRequestClose={() => setSheetOpen(false)}>
        <View style={styles.modal}>
          <View style={styles.sheetFrame}>
            <Pressable style={styles.backdrop} onPress={() => setSheetOpen(false)} accessibilityRole="button" accessibilityLabel="Kapat" />
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>Sırala ve Filtrele</Text>
              <ScrollView style={styles.sheetScroll} showsVerticalScrollIndicator={false}>
                <Text style={styles.sectionLabel}>Sıralama</Text>
                {sortOptions.map((option) => (
                  <Pressable
                    key={option.id}
                    style={styles.option}
                    accessibilityRole="button"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected: draftSort === option.id }}
                    onPress={() => setDraftSort(option.id)}>
                    <Text style={[styles.optionText, draftSort === option.id && styles.optionTextActive]}>
                      {option.label}
                    </Text>
                    {draftSort === option.id ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
                  </Pressable>
                ))}
                <Text style={styles.sectionLabel}>Filtrele</Text>
                <Text style={styles.filterLabel}>Kategori</Text>
                <FilterChoice label="Tümü" selected={draftCategory === null} onPress={() => setDraftCategory(null)} />
                {categories.map((item) => (
                  <FilterChoice
                    key={item.id}
                    label={item.label}
                    selected={draftCategory === item.id}
                    onPress={() => setDraftCategory(item.id)}
                  />
                ))}
                <Text style={styles.filterLabel}>Fiyat</Text>
                {priceOptions.map((option) => (
                  <FilterChoice
                    key={option.id}
                    label={option.label}
                    selected={draftPrice === option.id}
                    onPress={() => setDraftPrice(option.id)}
                  />
                ))}
              </ScrollView>
              <View style={styles.sheetActions}>
                <Pressable style={styles.clearButton} onPress={clearSheet} accessibilityRole="button">
                  <Text style={styles.clearText}>Temizle</Text>
                </Pressable>
                <Pressable style={styles.applyButton} onPress={applySheet} accessibilityRole="button">
                  <Text style={styles.applyText}>Uygula</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function FilterChoice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={styles.option}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}>
      <Text style={[styles.optionText, selected && styles.optionTextActive]}>{label}</Text>
      {selected ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
    </Pressable>
  );
}

function matchesPrice(value: number, band: PriceBand) {
  if (band === 'under100') {
    return value < 100;
  }
  if (band === 'mid') {
    return value >= 100 && value <= 300;
  }
  if (band === 'over300') {
    return value > 300;
  }
  return true;
}

function sortProducts(items: Product[], sort: SortKey) {
  const copy = [...items];
  if (sort === 'priceAsc') {
    copy.sort((a, b) => a.price - b.price);
  } else if (sort === 'priceDesc') {
    copy.sort((a, b) => b.price - a.price);
  } else if (sort === 'name') {
    copy.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }
  return copy;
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
  banner: {
    minHeight: 176,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#2A0A10',
  },
  bannerImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  bannerShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  bannerCopy: {
    flex: 1,
    width: '72%',
    padding: 16,
    justifyContent: 'center',
    zIndex: 1,
  },
  kicker: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: colors.white,
  },
  bannerTitle: {
    marginTop: 4,
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.white,
  },
  bannerSubtitle: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.9)',
  },
  cta: {
    alignSelf: 'flex-start',
    marginTop: 12,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ctaText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.white,
  },
  chips: {
    gap: 8,
    paddingTop: 14,
    paddingBottom: 4,
  },
  chip: {
    width: 78,
    height: 84,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 4,
    overflow: 'hidden',
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFF4F5',
  },
  chipLabel: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 15,
    color: colors.text,
  },
  chipLabelSelected: {
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  toolbar: {
    marginTop: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heading: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  sortButtonOn: {
    borderColor: colors.primary,
    backgroundColor: '#FFF4F5',
  },
  sortText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.text,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  cell: {
    width: '50%',
    padding: 6,
  },
  empty: {
    marginTop: 24,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  modal: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.canvas,
  },
  sheetFrame: {
    flex: 1,
    width: '100%',
    maxWidth: frameWidth,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20,10,12,0.45)',
  },
  sheet: {
    maxHeight: '82%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 18,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  sheetScroll: {
    flexGrow: 0,
    maxHeight: 420,
  },
  sheetTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
    marginBottom: 8,
  },
  sectionLabel: {
    marginTop: 6,
    marginBottom: 4,
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  filterLabel: {
    marginTop: 10,
    marginBottom: 2,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.muted,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  clearButton: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  applyButton: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.white,
  },
  option: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionText: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.text,
  },
  optionTextActive: {
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
