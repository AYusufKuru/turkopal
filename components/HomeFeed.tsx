import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { type HomeEntry } from '@/data/home';
import { useAuthStore } from '@/store/auth';
import { useLiveStore } from '@/store/live';
import { useSectionsStore } from '@/store/sections';
import { useUiStore } from '@/store/ui';
import { colors, fonts } from '@/theme/tokens';

export function HomeFeed() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const setMode = useUiStore((state) => state.setMode);
  const banners = useSectionsStore((state) => state.banners);
  const shopEntries = useSectionsStore((state) => state.shop);
  const auctionEntries = useSectionsStore((state) => state.auction);
  const categories = useSectionsStore((state) => state.stones);
  const onAir = useLiveStore((state) => state.onAir);
  const [bannerWidth, setBannerWidth] = useState(0);
  const [activeBanner, setActiveBanner] = useState(0);

  const open = (href: Href, auction = false) => {
    if (auction) {
      setMode('auction');
    }
    router.push(href);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.greeting}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={22} color={colors.white} />
        </View>
        <Text style={styles.greetingText}>
          <Text style={styles.hello}>Merhaba,{'\n'}</Text>
          <Text style={styles.name}>{session?.name ?? 'Misafir'} </Text>
          <Text>👋</Text>
        </Text>
      </View>

      <Pressable
        style={styles.search}
        onPress={() => router.push('/ara')}
        accessibilityRole="button"
        accessibilityLabel="Ara">
        <Ionicons name="search" size={18} color={colors.tabInactive} />
        <Text style={styles.searchText}>Doğal taş, kategori veya ürün ara...</Text>
      </Pressable>

      <View
        style={styles.bannerWrap}
        onLayout={(event) => setBannerWidth(event.nativeEvent.layout.width)}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          scrollEventThrottle={64}
          onScroll={(event) => {
            if (bannerWidth > 0) {
              setActiveBanner(Math.round(event.nativeEvent.contentOffset.x / bannerWidth));
            }
          }}>
          {bannerWidth > 0 &&
            banners.map((slide) => (
            <View key={slide.id} style={[styles.banner, { width: bannerWidth }]}>
              <Image source={slide.image} style={styles.bannerImage} resizeMode="cover" />
              <LinearGradient
                colors={['rgba(28,6,12,0.94)', 'rgba(28,6,12,0.72)', 'rgba(28,6,12,0.05)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.bannerCopy}>
                <Text style={styles.kicker}>TURKOPAL®</Text>
                <Text style={styles.bannerTitle}>{slide.title}</Text>
                <Text style={styles.bannerSubtitle}>{slide.subtitle}</Text>
                <Pressable style={styles.cta} onPress={() => open(slide.href)} accessibilityRole="button">
                  <Text style={styles.ctaText}>Keşfet</Text>
                  <Ionicons name="arrow-forward" size={14} color={colors.white} />
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
        <View style={styles.dots} pointerEvents="none">
          {banners.map((slide, index) => (
            <View key={slide.id} style={[styles.dot, index === activeBanner && styles.dotActive]} />
          ))}
        </View>
      </View>

      <View style={styles.row}>
        {shopEntries.map((entry) => (
          <EntryCard key={entry.id} entry={entry} onPress={() => open(entry.href, entry.auction)} />
        ))}
      </View>
      <View style={[styles.row, styles.rowSecond]}>
        {auctionEntries.map((entry) => (
          <EntryCard key={entry.id} entry={entry} wide onAir={onAir} onPress={() => open(entry.href, entry.auction)} />
        ))}
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Popüler Kategoriler</Text>
        <Pressable
          style={styles.sectionLink}
          onPress={() => router.push('/kategoriler')}
          accessibilityRole="button">
          <Text style={styles.sectionLinkText}>Tüm Kategoriler</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.primary} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
        {categories.map((category) => (
          <Pressable
            key={category.id}
            style={styles.category}
            onPress={() =>
              router.push({ pathname: '/magaza', params: { kategori: category.id } })
            }
            accessibilityRole="button"
            accessibilityLabel={category.name}>
            <Image source={category.image} style={styles.categoryImage} resizeMode="contain" />
            <Text style={styles.categoryName} numberOfLines={2}>
              {category.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </ScrollView>
  );
}

function EntryCard({
  entry,
  wide,
  onAir,
  onPress,
}: {
  entry: HomeEntry;
  wide?: boolean;
  onAir?: boolean;
  onPress: () => void;
}) {
  const small = useWindowDimensions().width < 380;
  return (
    <Pressable
      style={[styles.card, wide ? styles.cardWide : styles.cardNarrow]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={entry.title}>
      <Image source={entry.image} style={styles.cardImage} resizeMode="cover" />
      <LinearGradient
        colors={['rgba(92,16,28,0)', 'rgba(92,16,28,0.88)', 'rgba(62,10,18,0.98)']}
        style={styles.cardShade}
      />
      {entry.live && onAir ? (
        <View style={styles.live}>
          <Ionicons name="radio" size={11} color={colors.white} />
          <Text style={styles.liveText}>CANLI</Text>
        </View>
      ) : null}
      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          <Ionicons name={entry.icon} size={wide ? 16 : 18} color={colors.white} />
          <Ionicons name="chevron-forward" size={16} color={colors.white} />
        </View>
        <Text
          style={[styles.cardTitle, wide && styles.cardTitleWide, small && !wide && styles.cardTitleSmall]}
          numberOfLines={wide ? 2 : 4}>
          {entry.title}
        </Text>
        <Text style={styles.cardSubtitle} numberOfLines={2}>
          {entry.subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 28,
  },
  greeting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingText: {
    flex: 1,
  },
  hello: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  name: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  search: {
    marginTop: 14,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchText: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.tabInactive,
  },
  bannerWrap: {
    marginTop: 16,
  },
  banner: {
    // Yazısı kısa olan afiş de en uzunu kadar yüksek olur.
    flexGrow: 1,
    minHeight: 196,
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
  bannerCopy: {
    flex: 1,
    width: '68%',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 34,
    justifyContent: 'center',
  },
  kicker: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: 1.4,
    color: colors.white,
  },
  bannerTitle: {
    marginTop: 6,
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 28,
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
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ctaText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.white,
  },
  dots: {
    position: 'absolute',
    left: 18,
    bottom: 12,
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  dotActive: {
    backgroundColor: colors.primary,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  row: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 10,
  },
  rowSecond: {
    marginTop: 10,
  },
  card: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#4A1018',
  },
  cardNarrow: {
    flex: 1,
    minWidth: 0,
    height: 188,
  },
  cardWide: {
    flex: 1,
    minWidth: 0,
    height: 148,
  },
  cardImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  cardShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '72%',
  },
  live: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  liveText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.white,
    letterSpacing: 0.4,
  },
  cardBody: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingBottom: 12,
    paddingTop: 10,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    lineHeight: 19,
    color: colors.white,
  },
  cardTitleWide: {
    fontSize: 17,
    lineHeight: 22,
  },
  cardTitleSmall: {
    fontSize: 12,
    lineHeight: 16,
  },
  cardSubtitle: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.92)',
  },
  sectionHead: {
    marginTop: 22,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.text,
  },
  sectionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionLinkText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.primary,
  },
  categories: {
    gap: 10,
    paddingRight: 4,
  },
  category: {
    width: 96,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 6,
  },
  categoryImage: {
    width: 62,
    height: 62,
  },
  categoryName: {
    alignSelf: 'stretch',
    marginTop: 6,
    minHeight: 32,
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    color: colors.text,
  },
});
