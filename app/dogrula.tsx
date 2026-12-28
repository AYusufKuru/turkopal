import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { AuthButton, AuthField, AuthScreen, authStyles } from '@/components/AuthScreen';
import { useAuthStore } from '@/store/auth';

export default function VerifyScreen() {
  const router = useRouter();
  const email = useAuthStore((state) => state.pendingEmail);
  const verifyEmail = useAuthStore((state) => state.verifyEmail);
  const resendCode = useAuthStore((state) => state.resendCode);
  const [code, setCode] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!email) {
      router.replace('/giris');
    }
  }, [email, router]);

  const run = async (work: () => Promise<string | null>, success?: string) => {
    if (pending) {
      return;
    }
    setPending(true);
    const message = await work();
    setPending(false);
    setNote(message ?? success ?? null);
  };

  return (
    <AuthScreen title="E-postanı Doğrula">
      <Text style={authStyles.lead}>
        {email} adresine bir kod gönderdik. Kodu yazınca hesabın açılır. Gelmediyse istenmeyen posta klasörüne bak.
      </Text>
      <AuthField
        label="E-postadaki kod"
        value={code}
        onChangeText={(value) => {
          setCode(value.replace(/\D/g, '').slice(0, 10));
          setNote(null);
        }}
        placeholder="123456"
        keyboardType="number-pad"
        autoComplete="one-time-code"
      />
      {note ? <Text style={authStyles.error}>{note}</Text> : null}
      <AuthButton
        label={pending ? 'Bekle' : 'Doğrula'}
        disabled={pending}
        onPress={() => void run(() => verifyEmail(code))}
      />
      <AuthButton
        label="Kodu yeniden gönder"
        variant="outline"
        disabled={pending}
        onPress={() => void run(resendCode, 'Yeni kod gönderildi.')}
      />
    </AuthScreen>
  );
}
