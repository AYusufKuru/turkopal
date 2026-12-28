import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastStore } from '@/store/toast';
import { colors, fonts } from '@/theme/tokens';

export function CartToast() {
  const message = useToastStore((state) => state.message);
  const clear = useToastStore((state) => state.clear);
  const insets = useSafeAreaInsets();

  if (!message) {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 74 }]}>
      <Pressable style={styles.toast} onPress={clear} accessibilityRole="text" accessibilityLiveRegion="polite">
        <Ionicons name="checkmark-circle" size={18} color={colors.white} />
        <Text style={styles.text}>{message}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  toast: {
    maxWidth: 360,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primaryDark,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  text: {
    flexShrink: 1,
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.white,
  },
});
