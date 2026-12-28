import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthButton, AuthField, AuthScreen } from '@/components/AuthScreen';
import { ConsentCheck } from '@/components/ConsentCheck';
import { useAuthStore } from '@/store/auth';
import { colors, fonts } from '@/theme/tokens';

export default function RegisterScreen() {
  const router = useRouter();
  const register = useAuthStore((state) => state.register);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [terms, setTerms] = useState(false);

  const clearError = () => setError(null);

  const onSubmit = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    const message = await register({ name, email, password, phone, address, terms });
    setPending(false);
    setError(message);
    if (!message && useAuthStore.getState().pendingEmail) {
      router.push('/dogrula');
    }
  };

  return (
    <AuthScreen title="Kayıt Ol">
      <AuthField
        label="Ad soyad"
        value={name}
        onChangeText={(value) => {
          setName(value);
          clearError();
        }}
        placeholder="Adın ve soyadın"
        autoCapitalize="words"
        autoComplete="name"
      />
      <AuthField
        label="E-posta"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          clearError();
        }}
        placeholder="ornek@posta.com"
        keyboardType="email-address"
        autoComplete="email"
      />
      <AuthField
        label="Şifre"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          clearError();
        }}
        placeholder="En az 8 karakter"
        secureTextEntry
        autoComplete="new-password"
      />
      <AuthField
        label="Telefon"
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          clearError();
        }}
        placeholder="05xx xxx xx xx"
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      <AuthField
        label="Adres"
        value={address}
        onChangeText={(value) => {
          setAddress(value);
          clearError();
        }}
        placeholder="Mahalle, sokak, ilçe, il"
        autoCapitalize="sentences"
        autoComplete="street-address"
        multiline
      />
      <ConsentCheck
        checked={terms}
        onChange={(value) => {
          setTerms(value);
          clearError();
        }}
        label="18 yaşından büyüğüm. Kullanım koşullarını kabul ediyorum, KVKK aydınlatma metnini okudum."
        links={[
          { id: 'kosullar', label: 'Kullanım koşulları' },
          { id: 'gizlilik', label: 'KVKK aydınlatma metni' },
        ]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <AuthButton label={pending ? 'Kaydediliyor' : 'Kayıt Ol'} disabled={pending} onPress={onSubmit} />
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>Zaten hesabın var mı? </Text>
        <Link href="/giris">
          <Text style={styles.switchLink}>Giriş yap</Text>
        </Link>
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  error: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primary,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 22,
  },
  switchText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  switchLink: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
});
