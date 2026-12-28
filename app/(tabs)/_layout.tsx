import { Tabs, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { AppHeader } from '@/components/AppHeader';
import { AppTabBar } from '@/components/AppTabBar';
import { modeFromPath, useUiStore } from '@/store/ui';
import { colors } from '@/theme/tokens';

export default function TabLayout() {
  const pathname = usePathname();
  const setMode = useUiStore((state) => state.setMode);

  useEffect(() => {
    const next = modeFromPath(pathname);
    if (next) {
      setMode(next);
    }
  }, [pathname, setMode]);

  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{
        header: () => <AppHeader />,
        sceneStyle: { backgroundColor: colors.background },
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: 220 } },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Ana Sayfa' }} />
      <Tabs.Screen name="kategoriler" options={{ title: 'Kategoriler' }} />
      <Tabs.Screen name="magaza" options={{ title: 'Doğal Taş Mağazası' }} />
      <Tabs.Screen name="paket" options={{ title: 'Kendi Tasarımını Oluştur' }} />
      <Tabs.Screen name="ozel-tasarimlar" options={{ title: 'Özel Tasarımlar' }} />
      <Tabs.Screen name="ara" options={{ title: 'Ara' }} />
      <Tabs.Screen name="siparislerim" options={{ title: 'Siparişlerim' }} />
      <Tabs.Screen name="profil" options={{ title: 'Profilim' }} />
      <Tabs.Screen name="canli-mezat" options={{ title: 'Canlı Mezat' }} />
      <Tabs.Screen name="sureli-mezat" options={{ title: 'Süreli Mezat' }} />
    </Tabs>
  );
}
