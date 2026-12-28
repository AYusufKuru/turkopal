import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { colors, fonts } from '@/theme/tokens';

type ScreenProps = {
  title: string;
  children: ReactNode;
};

export function AuthScreen({ title, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/hosgeldin');
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Pressable style={styles.back} onPress={goBack} accessibilityRole="button" accessibilityLabel="Geri">
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}>
        <BrandMark size={30} />
        <Text style={styles.title}>{title}</Text>
        {children}
      </ScrollView>
    </View>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'number-pad';
  autoComplete?: TextInputProps['autoComplete'];
  autoCapitalize?: 'none' | 'words' | 'sentences';
  multiline?: boolean;
};

export function AuthField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete,
  multiline,
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.tabInactive}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        accessibilityLabel={label}
        autoCorrect={false}
        multiline={multiline}
        style={[styles.input, multiline && styles.area]}
      />
    </View>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: 'solid' | 'outline';
  disabled?: boolean;
};

export function AuthButton({ label, onPress, icon, variant = 'solid', disabled }: ButtonProps) {
  const solid = variant === 'solid';
  return (
    <Pressable
      style={[styles.button, solid ? styles.buttonSolid : styles.buttonOutline, disabled && styles.buttonOff]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button">
      {icon ? <Ionicons name={icon} size={20} color={solid ? colors.white : colors.primary} /> : null}
      <Text style={[styles.buttonText, solid ? styles.buttonTextSolid : styles.buttonTextOutline]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  back: {
    width: 44,
    height: 44,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 28,
    paddingTop: 12,
  },
  title: {
    marginTop: 22,
    marginBottom: 22,
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
  },
  field: {
    marginBottom: 14,
  },
  label: {
    marginBottom: 8,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.text,
  },
  input: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
  },
  area: {
    height: 88,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  button: {
    height: 54,
    borderRadius: 27,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  buttonOff: {
    opacity: 0.6,
  },
  buttonSolid: {
    backgroundColor: colors.primary,
  },
  buttonOutline: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  buttonText: {
    fontFamily: fonts.semibold,
    fontSize: 16,
  },
  buttonTextSolid: {
    color: colors.white,
  },
  buttonTextOutline: {
    color: colors.primary,
  },
});

export const authStyles = StyleSheet.create({
  lead: {
    marginBottom: 18,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
  error: {
    marginTop: 2,
    marginBottom: 4,
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  link: {
    alignSelf: 'flex-end',
    minHeight: 32,
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
});
