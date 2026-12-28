import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useSectionsStore } from '@/store/sections';
import { colors, fonts } from '@/theme/tokens';

export default function KategorilerScreen() {
  const router = useRouter();
  const categories = useSectionsStore((state) => state.stones);
  const designs = useSectionsStore((state) => state.designs);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Kategoriler</Text>
      <Text style={styles.section}>Doğal taşlar</Text>
      <View style={styles.grid}>
        {categories.map((item) => (
          <Pressable
            key={item.id}
            style={styles.stone}
            onPress={() => router.push({ pathname: '/magaza', params: { kategori: item.id } })}
            accessibilityRole="button"
            accessibilityLabel={item.name}>
            <View style={styles.stoneFrame}>
              <Image source={item.image} style={styles.stoneImage} resizeMode="cover" />
            </View>
            <Text style={styles.stoneName} numberOfLines={2}>
              {item.name}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.section}>Özel tasarımlar</Text>
      {designs.map((item) => (
        <Pressable
          key={item.id}
          style={styles.row}
          onPress={() => router.push({ pathname: '/ozel-tasarimlar', params: { kategori: item.id } })}
          accessibilityRole="button">
          <Image source={item.image} style={styles.photo} resizeMode="cover" />
          <Text style={styles.rowLabel}>{item.name}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      ))}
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
  },
  section: {
    marginTop: 18,
    marginBottom: 10,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  stone: {
    width: '33.33%',
    padding: 6,
    alignItems: 'center',
  },
  stoneFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  stoneImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  stoneName: {
    alignSelf: 'stretch',
    marginTop: 6,
    minHeight: 32,
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  photo: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#EFE8E4',
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
});
