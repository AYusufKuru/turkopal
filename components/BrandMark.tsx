import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';

type Props = {
  size?: number;
};

export function BrandMark({ size = 28 }: Props) {
  return (
    <View style={styles.row}>
      <Text style={[styles.word, { fontSize: size, letterSpacing: size > 30 ? 2.4 : 1.6 }]}>TURKOPAL</Text>
      <Text style={[styles.mark, { fontSize: Math.max(10, size * 0.34) }]}>®</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  word: {
    fontFamily: fonts.display,
    color: colors.primary,
  },
  mark: {
    fontFamily: fonts.display,
    color: colors.primary,
    marginTop: 2,
    marginLeft: 1,
  },
});
