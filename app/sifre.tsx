import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { AuthButton, AuthField, AuthScreen, authStyles } from '@/components/AuthScreen';
import { useAuthStore } from '@/store/auth';
import { useToastStore } from '@/store/toast';

export default function PasswordScreen() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const requestReset = useAuthStore((state) => state.requestReset);
  const finishReset = useAuthStore((state) => state.finishReset);
  const [email, setEmail] = useState(session?.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const run = async (work: () => Promise<string | null>, done: () => void) => {
    if (pending) {
      return;
    }
    setPending(true);
    const message = await work();
    setPending(false);
    setError(message);
    if (!message) {
      done();
    }
  };

  const send = () =>
    run(
      () => requestReset(email),
      () => {
        setSent(true);
        setCode('');
      },
    );

  return (
    <AuthScreen title={session?.userId ? 'Şifremi Değiştir' : 'Şifremi Unuttum'}>
      {sent ? (
        <>
          <Text style={authStyles.lead}>
            {email.trim()} adresiyle bir hesap varsa oraya bir kod gönderdik. Gelmediyse istenmeyen posta klasörüne bak.
          </Text>
          <AuthField
            label="E-postadaki kod"
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 10))}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
          />
          <AuthField
            label="Yeni şifre"
            value={password}
            onChangeText={setPassword}
            placeholder="En az 8 karakter"
            autoComplete="new-password"
            secureTextEntry
          />
          {error ? <Text style={authStyles.error}>{error}</Text> : null}
          <AuthButton
            label={pending ? 'Kaydediliyor' : 'Şifreyi Değiştir'}
            disabled={pending}
            onPress={() =>
              void run(
                () => finishReset(email, code, password),
                () => {
                  useToastStore.getState().show('Şifren değişti.');
                  router.replace('/');
                },
              )
            }
          />
          <AuthButton label="Kodu yeniden gönder" variant="outline" disabled={pending} onPress={() => void send()} />
        </>
      ) : (
        <>
          <Text style={authStyles.lead}>E-postana bir kod göndeririz, o kodla yeni şifre belirlersin.</Text>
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
          {error ? <Text style={authStyles.error}>{error}</Text> : null}
          <AuthButton label={pending ? 'Gönderiliyor' : 'Kod Gönder'} disabled={pending} onPress={() => void send()} />
        </>
      )}
    </AuthScreen>
  );
}
