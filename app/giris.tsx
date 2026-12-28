import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthButton, AuthField, AuthScreen, authStyles } from '@/components/AuthScreen';
import { useAuthStore } from '@/store/auth';
import { colors, fonts } from '@/theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async () => {
    if (pending) {
      return;
    }
    if (!email.trim() || !password) {
      setError('E-posta ve şifre gerekli.');
      return;
    }
    setPending(true);
    const message = await login(email, password);
    setPending(false);
    setError(message);
    if (message && useAuthStore.getState().pendingEmail) {
      router.push('/dogrula');
    }
  };

  return (
    <AuthScreen title="Giriş Yap">
      <AuthField
        label="E-posta"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setError(null);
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
          setError(null);
        }}
        placeholder="Şifren"
        secureTextEntry
        autoComplete="current-password"
      />
      <Pressable style={authStyles.link} onPress={() => router.push('/sifre')} accessibilityRole="link">
        <Text style={authStyles.linkText}>Şifremi unuttum</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <AuthButton label={pending ? 'Giriş yapılıyor' : 'Giriş Yap'} disabled={pending} onPress={onSubmit} />
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>Hesabın yok mu? </Text>
        <Link href="/kayit">
          <Text style={styles.switchLink}>Kayıt ol</Text>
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
