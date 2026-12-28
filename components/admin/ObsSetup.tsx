import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ActionButton, manageStyles } from '@/components/admin/bits';
import { fetchObs, type ObsCreds } from '@/lib/liveKit';
import { useToastStore } from '@/store/toast';
import { colors, fonts } from '@/theme/tokens';

// Bilgisayardaki OBS programının bu yayına bağlanması için gereken iki bilgi.
export function ObsSetup() {
  const show = useToastStore((state) => state.show);
  const [creds, setCreds] = useState<ObsCreds | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [asking, setAsking] = useState(false);
  // Artınca bilgiler yeniden istenir. reset: eski anahtar geçersiz olur.
  const [request, setRequest] = useState({ count: 0, reset: false });

  useEffect(() => {
    let cancelled = false;
    void fetchObs(request.reset).then((result) => {
      if (cancelled) {
        return;
      }
      if ('error' in result) {
        setProblem(result.error);
        return;
      }
      setCreds(result);
      if (request.reset) {
        show('Yeni anahtar hazır. OBS’e bunu yapıştır.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [request, show]);

  const load = (reset: boolean) => {
    setAsking(false);
    setProblem(null);
    setCreds(null);
    setRequest({ count: request.count + 1, reset });
  };

  const copy = (label: string, value: string) => {
    void Clipboard.setStringAsync(value).then(() => show(`${label} kopyalandı.`));
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>OBS bağlantısı</Text>
      <Text style={styles.text}>
        1. Bilgisayarda OBS’i aç, Ayarlar › Yayın bölümüne gir.{'\n'}
        2. Hizmet olarak “Özel” seç.{'\n'}
        3. Aşağıdaki sunucuyu ve yayın anahtarını yapıştır.{'\n'}
        4. OBS’te “Yayını Başlat”a bas. Görüntü yukarıda belirir, müşteriler sen başlatana kadar görmez.
      </Text>
      {problem ? (
        <>
          <Text style={manageStyles.error}>{problem}</Text>
          <ActionButton label="Tekrar dene" onPress={() => load(false)} />
        </>
      ) : creds ? (
        <>
          <Text style={styles.label}>Sunucu</Text>
          <Text style={styles.value} selectable>
            {creds.server}
          </Text>
          <ActionButton label="Sunucuyu kopyala" onPress={() => copy('Sunucu', creds.server)} />
          <Text style={styles.label}>Yayın anahtarı</Text>
          <Text style={styles.value} selectable={visible}>
            {visible ? creds.key : '••••••••••••'}
          </Text>
          <View style={styles.row}>
            <ActionButton label="Anahtarı kopyala" onPress={() => copy('Yayın anahtarı', creds.key)} />
            <ActionButton label={visible ? 'Gizle' : 'Göster'} onPress={() => setVisible(!visible)} />
          </View>
          <Text style={styles.warn}>Anahtarı kimseyle paylaşma, bilen biri yayınına görüntü gönderebilir.</Text>
          {asking ? (
            <View style={styles.row}>
              <ActionButton label="Evet, eskisi geçersiz olsun" strong onPress={() => load(true)} />
              <ActionButton label="Vazgeç" onPress={() => setAsking(false)} />
            </View>
          ) : (
            <ActionButton label="Anahtarı yenile" onPress={() => setAsking(true)} />
          )}
        </>
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  text: {
    marginTop: 6,
    marginBottom: 4,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.text,
  },
  label: {
    marginTop: 12,
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.muted,
  },
  value: {
    marginTop: 2,
    marginBottom: 6,
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  warn: {
    marginVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
});
