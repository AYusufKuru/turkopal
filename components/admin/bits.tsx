import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type KeyboardTypeOptions,
} from 'react-native';

import { pickCatalogImage, uploadCatalogImage, type PickedImage } from '@/lib/catalogImage';

import { colors, fonts } from '@/theme/tokens';

export function parseAmount(value: string) {
  const trimmed = value.trim().replace(/\s/g, '');
  if (!trimmed) {
    return null;
  }
  // "10.500" on bin beş yüzdür, "349.90" ise kuruşlu yazımdır.
  const grouped = trimmed.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(trimmed);
  const normalized = grouped ? trimmed.replace(/\./g, '').replace(',', '.') : trimmed;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

// Mezat tutarları kuruşsuzdur.
export function wholeAmount(value: string) {
  const amount = parseAmount(value);
  return amount != null && Number.isInteger(amount) ? String(amount) : '';
}

// Form kaydederken seçilen fotoğrafı yükler, ardından kaydı yollar.
export async function saveWithImage(
  image: PickedImage | null,
  save: (imagePath: string | undefined) => Promise<string | null>,
) {
  if (!image) {
    return save(undefined);
  }
  const uploaded = await uploadCatalogImage(image);
  return uploaded.path ? save(uploaded.path) : uploaded.message;
}

export function ImageField({
  current,
  picked,
  onPick,
}: {
  current: ImageSourcePropType | null;
  picked: PickedImage | null;
  onPick: (image: PickedImage) => void;
}) {
  const [failed, setFailed] = useState(false);
  const source = picked ? { uri: picked.uri } : current;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>Fotoğraf</Text>
      <View style={styles.imageRow}>
        {source ? <Image source={source} style={styles.image} resizeMode="cover" /> : null}
        <Pressable
          style={styles.button}
          onPress={() => {
            setFailed(false);
            pickCatalogImage()
              .then((image) => {
                if (image) {
                  onPick(image);
                }
              })
              .catch(() => setFailed(true));
          }}
          accessibilityRole="button">
          <Text style={styles.buttonText}>{source ? 'Değiştir' : 'Fotoğraf seç'}</Text>
        </Pressable>
      </View>
      {failed ? <Text style={styles.error}>Fotoğraf açılamadı. Tekrar dene.</Text> : null}
    </View>
  );
}

export function ChoiceField<T extends string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: { id: T; label: string }[];
  value: T | '';
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.choices}>
        {choices.map((item) => {
          const selected = item.id === value;
          return (
            <Pressable
              key={item.id}
              style={[styles.button, selected && styles.buttonOn]}
              onPress={() => onChange(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}>
              <Text style={[styles.buttonText, selected && styles.buttonTextOn]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ActionButton({
  label,
  onPress,
  strong,
  disabled,
}: {
  label: string;
  onPress: () => void;
  strong?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      style={[styles.button, strong && styles.buttonOn, disabled && styles.buttonOff]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button">
      <Text style={[styles.buttonText, strong && styles.buttonTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function ManageField({
  label,
  value,
  onChange,
  multiline,
  secure,
  placeholder,
  keyboard,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  secure?: boolean;
  placeholder?: string;
  keyboard?: KeyboardTypeOptions;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        style={[styles.input, multiline && styles.inputMulti]}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        secureTextEntry={secure}
        autoCapitalize={secure ? 'none' : 'sentences'}
        autoCorrect={false}
        keyboardType={keyboard}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function RecordCard({
  title,
  meta,
  editing,
  confirming,
  error,
  children,
  canEdit = true,
  onEdit,
  onClose,
  onSave,
  onAsk,
  onConfirm,
  onCancelAsk,
  extra,
  busy,
  askLabel = 'Sil',
  confirmLabel = 'Silinsin',
}: {
  title: string;
  meta?: string;
  editing: boolean;
  confirming: boolean;
  error: string | null;
  children?: ReactNode;
  canEdit?: boolean;
  onEdit: () => void;
  onClose: () => void;
  onSave: () => void;
  onAsk?: () => void;
  onConfirm?: () => void;
  onCancelAsk?: () => void;
  extra?: ReactNode;
  busy?: boolean;
  askLabel?: string;
  confirmLabel?: string;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      {editing ? children : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {extra}
      {busy ? <ActivityIndicator style={styles.busy} color={colors.primary} /> : null}
      <View style={[styles.actions, busy && styles.buttonOff]} pointerEvents={busy ? 'none' : 'auto'}>
        {editing ? (
          <>
            <Pressable style={[styles.button, styles.buttonOn]} onPress={onSave} accessibilityRole="button">
              <Text style={[styles.buttonText, styles.buttonTextOn]}>Kaydet</Text>
            </Pressable>
            <Pressable style={styles.button} onPress={onClose} accessibilityRole="button">
              <Text style={styles.buttonText}>Vazgeç</Text>
            </Pressable>
          </>
        ) : canEdit ? (
          <Pressable style={styles.button} onPress={onEdit} accessibilityRole="button">
            <Text style={styles.buttonText}>Düzenle</Text>
          </Pressable>
        ) : null}
        {onAsk && !confirming ? (
          <Pressable style={styles.button} onPress={onAsk} accessibilityRole="button">
            <Text style={styles.buttonText}>{askLabel}</Text>
          </Pressable>
        ) : null}
        {confirming ? (
          <>
            <Pressable style={[styles.button, styles.buttonOn]} onPress={onConfirm} accessibilityRole="button">
              <Text style={[styles.buttonText, styles.buttonTextOn]}>{confirmLabel}</Text>
            </Pressable>
            <Pressable style={styles.button} onPress={onCancelAsk} accessibilityRole="button">
              <Text style={styles.buttonText}>Vazgeç</Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

export function RemovedRow({ name, onRestore }: { name: string; onRestore: () => void }) {
  return (
    <View style={styles.removed}>
      <Text style={styles.meta} numberOfLines={1}>
        Silindi · {name}
      </Text>
      <Pressable onPress={onRestore} accessibilityRole="button">
        <Text style={styles.restore}>Geri al</Text>
      </Pressable>
    </View>
  );
}

export const manageStyles = StyleSheet.create({
  empty: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  error: {
    marginVertical: 8,
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.primary,
  },
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  group: {
    marginTop: 16,
    marginBottom: 6,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.muted,
  },
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 12,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  meta: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  field: {
    marginTop: 10,
  },
  fieldLabel: {
    marginBottom: 4,
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.muted,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background,
  },
  inputMulti: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  busy: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  buttonOff: {
    opacity: 0.45,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  imageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  image: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  error: {
    marginTop: 8,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primary,
  },
  actions: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  button: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.surface,
  },
  buttonOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  buttonText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.text,
  },
  buttonTextOn: {
    color: colors.white,
  },
  removed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  restore: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.primary,
  },
});
