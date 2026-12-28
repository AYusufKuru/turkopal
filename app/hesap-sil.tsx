import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthButton, AuthField, authStyles } from '@/components/AuthScreen';
import { PlainPage } from '@/components/PlainPage';
import { isAdminSession } from '@/lib/admin';
import { useAuthStore } from '@/store/auth';
import { useSettingsStore } from '@/store/settings';
import { colors, fonts } from '@/theme/tokens';

export default function DeleteAccountScreen() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const deleteAccount = useAuthStore((state) => state.deleteAccount);
  const shopEmail = useSettingsStore((state) => state.shop.email);
  const known = session?.userId ? session.email : null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (done) {
    return (
      <PlainPage title="Hesabın silindi">
        <Text style={styles.text}>Hesabın ve kişisel bilgilerin silindi.</Text>
        <AuthButton label="Tamam" onPress={() => router.replace('/')} />
      </PlainPage>
    );
  }

  if (isAdminSession(session)) {
    return (
      <PlainPage title="Hesabımı sil">
        <Text style={styles.text}>Yönetici hesabı uygulamadan silinemez.</Text>
      </PlainPage>
    );
  }

  const remove = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    const message = await deleteAccount(known ?? email, password);
    setPending(false);
    setAsking(false);
    setError(message);
    setDone(!message);
  };

  return (
    <PlainPage title="Hesabımı sil">
      <Text style={styles.text}>
        Silinenler: profilin, adreslerin, tekliflerin, sohbet mesajların, favorilerin, paketlerin, özel tasarım için
        yüklediğin görseller ve bildirim kaydın. Bu işlem geri alınamaz.
      </Text>
      <Text style={styles.text}>
        Kalanlar: vermiş olduğun siparişler ve fatura bilgileri, yasal saklama süresi boyunca. Devam eden siparişlerin
        teslim edilir.
      </Text>
      <View style={styles.form}>
        {known ? (
          <Text style={styles.text}>Hesap: {known}</Text>
        ) : (
          <AuthField
            label="E-posta"
            value={email}
            onChangeText={setEmail}
            placeholder="ornek@posta.com"
            keyboardType="email-address"
            autoComplete="email"
          />
        )}
        <AuthField
          label="Şifren"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setError(null);
          }}
          placeholder="Onaylamak için şifreni yaz"
          autoComplete="current-password"
          secureTextEntry
        />
        {error ? <Text style={authStyles.error}>{error}</Text> : null}
        {asking ? (
          <>
            <Text style={styles.ask}>Hesabın kalıcı olarak silinsin mi?</Text>
            <AuthButton label={pending ? 'Siliniyor' : 'Evet, hesabımı sil'} disabled={pending} onPress={() => void remove()} />
            <AuthButton label="Vazgeç" variant="outline" disabled={pending} onPress={() => setAsking(false)} />
          </>
        ) : (
          <AuthButton
            label="Hesabımı sil"
            onPress={() => {
              if (!password || (!known && !email.trim())) {
                setError('E-posta ve şifre gerekli.');
                return;
              }
              setAsking(true);
            }}
          />
        )}
        <Text style={styles.text}>
          Şifreni bilmiyorsan giriş ekranındaki “Şifremi unuttum” ile yenile
          {shopEmail ? ` ya da ${shopEmail} adresine yaz.` : '.'}
        </Text>
      </View>
    </PlainPage>
  );
}

const styles = StyleSheet.create({
  text: {
    marginTop: 12,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  form: {
    marginTop: 20,
  },
  ask: {
    marginTop: 6,
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
});
