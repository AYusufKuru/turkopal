import { usePathname } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { AppTabBar } from '@/components/AppTabBar';
import { modeFromPath, useUiStore } from '@/store/ui';
import { colors } from '@/theme/tokens';

export function OverlayFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const setMode = useUiStore((state) => state.setMode);

  useEffect(() => {
    const next = modeFromPath(pathname);
    if (next) {
      setMode(next);
    }
  }, [pathname, setMode]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AppHeader />
      <View style={{ flex: 1 }}>{children}</View>
      <AppTabBar />
    </View>
  );
}
