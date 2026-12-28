import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { ActionButton, manageStyles } from '@/components/admin/bits';
import { deleteDesignRequest, listDesignRequests, type AdminDesignRequest } from '@/lib/designRequests';
import { colors, fonts } from '@/theme/tokens';

export function RequestsPanel() {
  const [rows, setRows] = useState<AdminDesignRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);

  const remove = async (row: AdminDesignRequest) => {
    setBusy(true);
    const message = await deleteDesignRequest(row);
    setBusy(false);
    setConfirming(null);
    setError(message ? { id: row.id, text: message } : null);
    if (!message) {
      setRows((list) => list?.filter((item) => item.id !== row.id) ?? null);
    }
  };

  useEffect(() => {
    let cancel = false;
    void listDesignRequests().then((next) => {
      if (cancel) {
        return;
      }
      setRows(next);
      setFailed(!next);
    });
    return () => {
      cancel = true;
    };
  }, []);

  if (failed) {
    return <Text style={manageStyles.empty}>Talepler sunucudan alınamadı. Tekrar dene.</Text>;
  }
  if (!rows) {
    return <ActivityIndicator color={colors.primary} />;
  }
  if (rows.length === 0) {
    return <Text style={manageStyles.empty}>Henüz tasarım talebi yok.</Text>;
  }
  return rows.map((row) => (
    <View key={row.id} style={styles.card}>
      <Text style={styles.title}>
        {row.id} · {row.name}
      </Text>
      <Text style={styles.text} selectable>
        {row.phone}
      </Text>
      <Text style={styles.text}>
        {row.color} · {row.qty} adet · {new Date(row.createdAt).toLocaleString('tr-TR')}
      </Text>
      {row.note ? <Text style={styles.text}>{row.note}</Text> : null}
      {row.imageUrl ? (
        <Image source={{ uri: row.imageUrl }} style={styles.image} resizeMode="contain" />
      ) : (
        <Text style={styles.text}>Görsel açılamadı.</Text>
      )}
      {error?.id === row.id ? <Text style={styles.error}>{error.text}</Text> : null}
      <View style={styles.actions}>
        {confirming === row.id ? (
          <>
            <ActionButton label="Talep silinsin" strong disabled={busy} onPress={() => void remove(row)} />
            <ActionButton label="Vazgeç" disabled={busy} onPress={() => setConfirming(null)} />
          </>
        ) : (
          <ActionButton label="Sil" disabled={busy} onPress={() => setConfirming(row.id)} />
        )}
      </View>
    </View>
  ));
}

const styles = StyleSheet.create({
  card: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    padding: 12,
    gap: 4,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  text: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primary,
  },
  actions: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 8,
  },
  image: {
    marginTop: 8,
    width: '100%',
    height: 220,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
});
