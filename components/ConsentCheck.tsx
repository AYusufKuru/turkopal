import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { LegalId } from '@/data/legal';
import { colors, fonts } from '@/theme/tokens';

export function ConsentCheck({
  checked,
  onChange,
  label,
  links,
  light,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  links: { id: LegalId; label: string }[];
  light?: boolean;
}) {
  const router = useRouter();
  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.row}
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}>
        <Ionicons
          name={checked ? 'checkbox' : 'square-outline'}
          size={22}
          color={light ? colors.white : colors.primary}
        />
        <Text style={[styles.label, light && styles.light]}>{label}</Text>
      </Pressable>
      <View style={styles.links}>
        {links.map((item) => (
          <Pressable
            key={item.id}
            hitSlop={8}
            onPress={() => router.push({ pathname: '/yasal/[belge]', params: { belge: item.id } })}
            accessibilityRole="link">
            <Text style={[styles.link, light && styles.light]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  label: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
  },
  links: {
    marginTop: 6,
    marginLeft: 32,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 6,
  },
  link: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  light: {
    color: colors.white,
  },
});
