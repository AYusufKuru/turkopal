import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { BagOrder } from '@/lib/account';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

const returnWindow = 15 * 24 * 3600000;

function allowedKind(order: BagOrder) {
  if (order.status === 'Hazırlanıyor' || order.status === 'Hazır') {
    return 'iptal' as const;
  }
  const late = order.deliveredAt != null && order.deliveredAt < Date.now() - returnWindow;
  if ((order.status === 'Kargoya verildi' || order.status === 'Teslim edildi') && !late) {
    return 'iade' as const;
  }
  return null;
}

export function OrderRequest({ order }: { order: BagOrder }) {
  const requestChange = useShopStore((state) => state.requestChange);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kind = allowedKind(order);
  const request = order.request;
  const waiting = request?.status === 'bekliyor';
  const label = kind === 'iptal' ? 'Siparişi iptal et' : 'İade talebi oluştur';

  const send = async () => {
    if (busy || !kind) {
      return;
    }
    setBusy(true);
    const message = await requestChange(order.id, kind, note);
    setBusy(false);
    setError(message);
    if (!message) {
      setOpen(false);
      setNote('');
    }
  };

  return (
    <View>
      {request ? (
        <View style={styles.box}>
          <Text style={styles.title}>
            {request.kind === 'iptal' ? 'İptal talebin' : 'İade talebin'}{' '}
            {waiting ? 'inceleniyor' : request.status}
          </Text>
          {request.reply ? <Text style={styles.text}>{request.reply}</Text> : null}
        </View>
      ) : null}
      {kind && !waiting && !(request?.kind === kind && request.status === 'onaylandı') ? (
        open ? (
          <View style={styles.box}>
            <Text style={styles.title}>{label}</Text>
            <TextInput
              value={note}
              onChangeText={(value) => setNote(value.slice(0, 1000))}
              style={styles.input}
              placeholder="Sebebini yazabilirsin (isteğe bağlı)"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Talep sebebi"
              multiline
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.row}>
              <Pressable
                style={[styles.button, styles.solid, busy && styles.busy]}
                disabled={busy}
                onPress={() => void send()}
                accessibilityRole="button">
                <Text style={styles.solidText}>{busy ? 'Gönderiliyor…' : 'Talebi gönder'}</Text>
              </Pressable>
              <Pressable style={styles.button} onPress={() => setOpen(false)} accessibilityRole="button">
                <Text style={styles.buttonText}>Vazgeç</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable style={[styles.button, styles.opener]} onPress={() => setOpen(true)} accessibilityRole="button">
            <Text style={styles.buttonText}>{label}</Text>
          </Pressable>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  text: {
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  input: {
    marginTop: 10,
    minHeight: 80,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top',
  },
  error: {
    marginTop: 8,
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  row: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  button: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opener: {
    marginTop: 14,
    alignSelf: 'flex-start',
  },
  solid: {
    backgroundColor: colors.primary,
  },
  busy: {
    opacity: 0.6,
  },
  buttonText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
  solidText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.white,
  },
});
