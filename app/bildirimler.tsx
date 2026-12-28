import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OverlayFrame } from '@/components/OverlayFrame';
import { useOpenLink } from '@/lib/useOpenLink';
import { useNoticeStore } from '@/store/notices';
import { colors, fonts } from '@/theme/tokens';

function formatWhen(at: number) {
  const diff = Date.now() - at;
  if (diff < 60_000) {
    return 'Az önce';
  }
  if (diff < 3_600_000) {
    return `${Math.floor(diff / 60_000)} dk önce`;
  }
  return new Date(at).toLocaleString('tr-TR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function BildirimlerScreen() {
  const openLink = useOpenLink();
  const notices = useNoticeStore((state) => state.notices);
  const markAllRead = useNoticeStore((state) => state.markAllRead);

  const refresh = useNoticeStore((state) => state.refresh);

  useEffect(() => {
    markAllRead();
    void refresh().then(markAllRead);
  }, [markAllRead, refresh]);

  return (
    <OverlayFrame>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Bildirimler</Text>
        {notices.length === 0 ? (
          <Text style={styles.empty}>Yeni bildirimin yok.</Text>
        ) : (
          notices.map((item) => {
            const body = (
              <>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  {item.link ? <Ionicons name="chevron-forward" size={16} color={colors.muted} /> : null}
                </View>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.when}>{formatWhen(item.at)}</Text>
              </>
            );
            if (!item.link) {
              return (
                <View key={item.id} style={styles.card}>
                  {body}
                </View>
              );
            }
            return (
              <Pressable
                key={item.id}
                style={styles.card}
                onPress={() => openLink(item.link!)}
                accessibilityRole="button">
                {body}
              </Pressable>
            );
          })
        )}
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
    color: colors.muted,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  body: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  when: {
    marginTop: 8,
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.muted,
  },
});
