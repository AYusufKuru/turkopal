import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { Stack as NativeStack } from 'expo-router';
import { Stack as WebStack } from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Image, KeyboardAvoidingView, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CartToast } from '@/components/CartToast';
import { NoticeOpener } from '@/components/NoticeOpener';
import { isAdminSession } from '@/lib/admin';
import { watchLiveRoom } from '@/lib/liveRoom';
import { prepareNotifications } from '@/lib/notify';
import { registerPush } from '@/lib/push';
import { refreshFromServer } from '@/lib/refresh';
import { restoreSession, useAuthStore } from '@/store/auth';
import { useDirectoryStore } from '@/store/directory';
import { restoreLiveReminders } from '@/store/live';
import { frameWidth } from '@/theme/layout';
import { colors } from '@/theme/tokens';

const Stack = Platform.OS === 'web' ? WebStack : NativeStack;

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: 'hosgeldin',
};

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [loaded, error] = useFonts({
    PlayfairDisplay_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    ...Ionicons.font,
  });
  const [open, setOpen] = useState(false);
  const [holdDone, setHoldDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setHoldDone(true), 1400);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if ((!loaded && !error) || !holdDone) return;
    setOpen(true);
    SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, error, holdDone]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOpen(true);
      SplashScreen.hideAsync().catch(() => undefined);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  if (!open) {
    return (
      <View style={styles.loadingFrame}>
        <Image
          source={require('../assets/icons/loadinscreen.jpeg')}
          style={styles.loading}
          resizeMode="cover"
          onLoadEnd={() => {
            SplashScreen.hideAsync().catch(() => undefined);
          }}
        />
      </View>
    );
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const session = useAuthStore((state) => state.session);
  const admin = isAdminSession(session);
  useDirectoryStore((state) => state.revision);

  useEffect(() => {
    void prepareNotifications()
      .then(() => {
        restoreLiveReminders();
        void registerPush();
      })
      .catch(() => undefined);
    return watchLiveRoom();
  }, []);

  useEffect(() => {
    void restoreSession();
    void refreshFromServer();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshFromServer();
      }
    });
    return () => listener.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <View style={styles.canvas}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView style={styles.phone} behavior="padding">
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'slide_from_right',
              contentStyle: { backgroundColor: colors.background },
              // Mobil tarayıcıda sayfa ekran boyunda kalsın, içerik kendi içinde kaysın.
              cardStyle: { flex: 1, overflow: 'hidden', backgroundColor: colors.background },
            }}>
            <Stack.Protected guard={session === null} redirectTo="/">
              <Stack.Screen name="hosgeldin" />
              <Stack.Screen name="giris" />
              <Stack.Screen name="kayit" />
              <Stack.Screen name="dogrula" />
            </Stack.Protected>
            <Stack.Screen name="sifre" />
            <Stack.Screen name="hesap-sil" />
            <Stack.Screen name="yasal/[belge]" />
            <Stack.Protected guard={session !== null} redirectTo="/hosgeldin">
              <Stack.Screen name="bildirimler" />
            </Stack.Protected>
            {/* Yönetici yalnız yönetim ekranını kullanır, mağaza sayfaları ona kapalıdır. */}
            <Stack.Protected guard={admin} redirectTo={session ? '/' : '/hosgeldin'}>
              <Stack.Screen name="yonetim" />
            </Stack.Protected>
            <Stack.Protected guard={session !== null && !admin} redirectTo={session ? '/yonetim' : '/hosgeldin'}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="urun/[id]" />
              <Stack.Screen name="sepet" />
              <Stack.Screen name="paketlerim" />
              <Stack.Screen name="paket-olustur" />
              <Stack.Screen name="favoriler" />
              <Stack.Screen name="lot/[id]" />
              <Stack.Screen name="takipler" />
              <Stack.Screen name="teklifler" />
              <Stack.Screen name="yayin/[id]" />
              <Stack.Screen name="hatirlatmalar" />
              <Stack.Screen name="siparis/[id]" />
            </Stack.Protected>
          </Stack>
          <CartToast />
          {Platform.OS !== 'web' && session ? <NoticeOpener /> : null}
        </KeyboardAvoidingView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = {
  canvas: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center' as const,
  },
  phone: {
    flex: 1,
    width: '100%' as const,
    maxWidth: frameWidth,
    overflow: 'hidden' as const,
    backgroundColor: colors.background,
  },
  loadingFrame: {
    flex: 1,
    backgroundColor: '#01302C',
    alignItems: 'center' as const,
  },
  loading: {
    position: 'absolute' as const,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%' as const,
    height: '100%' as const,
  },
};
