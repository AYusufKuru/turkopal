import { TextInput, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatBid, minManualRaise, raisePresets } from '@/data/auctions';
import { colors, fonts } from '@/theme/tokens';

export function manualRaise(text: string) {
  const digits = text.replace(/\D/g, '');
  if (!digits) {
    return null;
  }
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

export function chosenRaise(preset: number | null, custom: string, minRaise = minManualRaise) {
  if (custom.length > 0) {
    const typed = manualRaise(custom);
    return typed != null && typed >= minRaise ? typed : null;
  }
  return preset;
}

export function RaiseChoices({
  preset,
  custom,
  onPreset,
  onCustom,
  overlay,
  presets = raisePresets(),
  minRaise = minManualRaise,
}: {
  preset: number | null;
  custom: string;
  onPreset: (amount: number) => void;
  onCustom: (text: string) => void;
  overlay?: boolean;
  presets?: number[];
  minRaise?: number;
}) {
  const customOn = custom.length > 0;
  return (
    <View style={styles.row}>
      {presets.map((amount) => {
        const selected = !customOn && preset === amount;
        return (
          <Pressable
            key={amount}
            style={[styles.choice, overlay && styles.choiceOverlay, selected && styles.choiceOn]}
            onPress={() => onPreset(amount)}
            accessibilityRole="button"
            accessibilityState={{ selected }}>
            <Text style={[styles.choiceText, selected && styles.choiceTextOn]} numberOfLines={1}>
              {amount === 0 ? 'Açılış' : `+${formatBid(amount).slice(1)}`}
            </Text>
          </Pressable>
        );
      })}
      <TextInput
        value={custom}
        onChangeText={(text) => onCustom(text.replace(/\D/g, '').slice(0, 9))}
        placeholder="Artış"
        placeholderTextColor={colors.muted}
        keyboardType="number-pad"
        inputMode="numeric"
        style={[styles.input, overlay && styles.choiceOverlay, customOn && styles.choiceOn]}
        accessibilityLabel={`Artışı elle gir, en az ${minRaise} TL`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 6,
  },
  choice: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceOverlay: {
    borderColor: 'rgba(255,255,255,0.7)',
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  choiceOn: {
    borderColor: colors.primary,
    backgroundColor: '#FFF4F5',
  },
  choiceText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.primary,
  },
  choiceTextOn: {
    fontFamily: fonts.bold,
  },
  input: {
    flex: 1.15,
    minWidth: 0,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.text,
    textAlign: 'center',
  },
});
