import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthButton } from '@/components/AuthScreen';
import { BrandMark } from '@/components/BrandMark';
import { legalTitles } from '@/data/legal';
import { useAuthStore } from '@/store/auth';
import { colors, fonts } from '@/theme/tokens';

const stones = require('../assets/images/welcome-stones.jpg');

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const continueAsGuest = useAuthStore((state) => state.continueAsGuest);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 }]}
      bounces={false}>
      <View style={styles.hero}>
        <BrandMark size={36} />
        <View style={styles.diamond} />
        <Text style={styles.title}>Doğal Taş Dünyasına{'\n'}Hoş Geldiniz</Text>
        <Text style={styles.subtitle}>Keşfet, paketini oluştur ve mezatlara katıl.</Text>
        <Image source={stones} style={styles.stones} resizeMode="contain" accessibilityLabel="Doğal taşlar" />
      </View>

      <View style={styles.actions}>
        <AuthButton label="Giriş Yap" icon="log-in-outline" onPress={() => router.push('/giris')} />
        <AuthButton
          label="Kayıt Ol"
          icon="person-add-outline"
          variant="outline"
          onPress={() => router.push('/kayit')}
        />
        <Pressable style={styles.guest} onPress={continueAsGuest} accessibilityRole="link">
          <Text style={styles.guestText}>Misafir olarak devam et</Text>
        </Pressable>
        <View style={styles.legal}>
          {(['gizlilik', 'kosullar', 'iletisim'] as const).map((id) => (
            <Pressable
              key={id}
              hitSlop={8}
              onPress={() => router.push({ pathname: '/yasal/[belge]', params: { belge: id } })}
              accessibilityRole="link">
              <Text style={styles.legalText}>{id === 'gizlilik' ? 'Gizlilik ve KVKK' : legalTitles[id]}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8F4F1',
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 28,
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
  },
  diamond: {
    width: 7,
    height: 7,
    marginTop: 18,
    marginBottom: 18,
    backgroundColor: colors.primary,
    transform: [{ rotate: '45deg' }],
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 38,
    textAlign: 'center',
    color: '#7C1A2E',
  },
  subtitle: {
    marginTop: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    color: colors.muted,
  },
  stones: {
    width: '100%',
    height: 230,
    marginTop: 8,
  },
  actions: {
    marginTop: 12,
  },
  guest: {
    alignSelf: 'center',
    marginTop: 16,
    paddingVertical: 8,
  },
  guestText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
    textDecorationLine: 'underline',
  },
  legal: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 16,
    rowGap: 8,
  },
  legalText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
  },
});
