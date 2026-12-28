import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { sharePage } from '@/lib/share';
import type { NoticeLink } from '@/lib/account';
import { useNoticeStore } from '@/store/notices';
import { colors, fonts } from '@/theme/tokens';

export function ShareButton({ title, path, link }: { title: string; path: string; link: NoticeLink }) {
  const push = useNoticeStore((state) => state.push);
  const [pending, setPending] = useState(false);

  const onPress = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    const result = await sharePage(title, path);
    setPending(false);
    if (result) {
      push({ title: result.title, body: result.body, link });
    }
  };

  return (
    <Pressable style={styles.button} onPress={onPress} accessibilityRole="button" accessibilityLabel="Paylaş">
      <Ionicons name="share-social-outline" size={16} color={colors.primary} />
      <Text style={styles.label}>{pending ? 'Paylaşılıyor' : 'Paylaş'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: 14,
    alignSelf: 'flex-start',
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
});
