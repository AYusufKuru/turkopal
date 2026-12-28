import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { PlainPage } from '@/components/PlainPage';
import { legalDate, legalIds, legalSections, legalTitles, legalVersion, type LegalId } from '@/data/legal';
import { useSettingsStore } from '@/store/settings';
import { colors, fonts } from '@/theme/tokens';

export default function LegalScreen() {
  const router = useRouter();
  const { belge } = useLocalSearchParams<{ belge: string }>();
  const id = legalIds.find((item) => item === belge) as LegalId | undefined;
  const shop = useSettingsStore((state) => state.shop);
  const refresh = useSettingsStore((state) => state.refresh);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!id) {
    return (
      <PlainPage title="Sayfa bulunamadı">
        <Text style={styles.text}>Aradığın sayfa yok.</Text>
      </PlainPage>
    );
  }

  return (
    <PlainPage title={legalTitles[id]}>
      {id === 'iletisim' ? null : (
        <Text style={styles.date}>
          Sürüm {legalVersion} · {legalDate}
        </Text>
      )}
      {legalSections(id, shop).map((section) => (
        <View key={section.heading} style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            {section.heading}
          </Text>
          <Text style={styles.text} selectable>
            {section.text}
          </Text>
        </View>
      ))}
      {id === 'iletisim' ? (
        <View style={styles.actions}>
          {shop.phone ? (
            <Pressable
              style={styles.action}
              onPress={() => void Linking.openURL(`tel:${shop.phone.replace(/[^\d+]/g, '')}`).catch(() => undefined)}
              accessibilityRole="link">
              <Text style={styles.actionText}>Ara</Text>
            </Pressable>
          ) : null}
          {shop.email ? (
            <Pressable
              style={styles.action}
              onPress={() => void Linking.openURL(`mailto:${shop.email}`).catch(() => undefined)}
              accessibilityRole="link">
              <Text style={styles.actionText}>E-posta yaz</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={styles.others}>
        {legalIds
          .filter((item) => item !== id)
          .map((item) => (
            <Pressable
              key={item}
              style={styles.other}
              onPress={() => router.replace({ pathname: '/yasal/[belge]', params: { belge: item } })}
              accessibilityRole="link">
              <Text style={styles.link}>{legalTitles[item]}</Text>
            </Pressable>
          ))}
      </View>
    </PlainPage>
  );
}

const styles = StyleSheet.create({
  date: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  section: {
    marginTop: 18,
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  text: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  actions: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
  },
  action: {
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.white,
  },
  others: {
    marginTop: 28,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  other: {
    minHeight: 40,
    justifyContent: 'center',
  },
  link: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
});
