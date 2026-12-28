import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, type Href } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState, type ComponentProps } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isAdminSession } from '@/lib/admin';
import { adminMore, adminTabs } from '@/lib/adminSections';
import { useAuthStore } from '@/store/auth';
import { useLiveStore } from '@/store/live';
import { useUiStore, type NavMode } from '@/store/ui';
import { colors, fonts } from '@/theme/tokens';

type IonName = ComponentProps<typeof Ionicons>['name'];

type TabItem = {
  name: string;
  label: string;
  icon: IonName;
  iconActive: IonName;
  mode: NavMode | 'keep';
};

const shopTabs: TabItem[] = [
  { name: 'index', label: 'Ana Sayfa', icon: 'home-outline', iconActive: 'home', mode: 'shop' },
  { name: 'kategoriler', label: 'Kategoriler', icon: 'grid-outline', iconActive: 'grid', mode: 'keep' },
  { name: 'ara', label: 'Ara', icon: 'search-outline', iconActive: 'search', mode: 'shop' },
  { name: 'siparislerim', label: 'Siparişlerim', icon: 'cube-outline', iconActive: 'cube', mode: 'shop' },
  { name: 'profil', label: 'Profilim', icon: 'person-outline', iconActive: 'person', mode: 'keep' },
];

const tabHrefs: Record<string, Href> = {
  index: '/',
  kategoriler: '/kategoriler',
  ara: '/ara',
  siparislerim: '/siparislerim',
  profil: '/profil',
  'canli-mezat': '/canli-mezat',
  'sureli-mezat': '/sureli-mezat',
};

const auctionTabs: TabItem[] = [
  { name: 'index', label: 'Ana Sayfa', icon: 'home-outline', iconActive: 'home', mode: 'shop' },
  { name: 'kategoriler', label: 'Kategoriler', icon: 'grid-outline', iconActive: 'grid', mode: 'keep' },
  { name: 'canli-mezat', label: 'Canlı Mezat', icon: 'radio-outline', iconActive: 'radio', mode: 'auction' },
  { name: 'sureli-mezat', label: 'Süreli Mezat', icon: 'timer-outline', iconActive: 'timer', mode: 'auction' },
  { name: 'profil', label: 'Profilim', icon: 'person-outline', iconActive: 'person', mode: 'keep' },
];

export function AppTabBar({ state, navigateToTab }: Partial<BottomTabBarProps> = {}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const mode = useUiStore((store) => store.mode);
  const setMode = useUiStore((store) => store.setMode);
  const tabs = mode === 'auction' ? auctionTabs : shopTabs;
  const current = state?.routes[state.index]?.name;
  const admin = useAuthStore((store) => isAdminSession(store.session));
  const pathname = usePathname();
  const section = useUiStore((store) => store.adminSection);
  const setSection = useUiStore((store) => store.setAdminSection);
  const onAir = useLiveStore((store) => store.onAir);
  const [typing, setTyping] = useState(false);

  // Klavye açıkken ekran kısalır, yer kalsın diye alt menü gizlenir.
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  if (typing) {
    return null;
  }

  if (admin) {
    const onDesk = pathname.startsWith('/yonetim');
    return (
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {adminTabs.map((item) => (
          <TabButton
            key={item.id}
            label={item.label}
            icon={item.icon}
            iconActive={item.iconActive}
            focused={
              onDesk &&
              (section === item.id || (item.id === 'diger' && adminMore.some((entry) => entry.id === section)))
            }
            dot={item.id === 'canli' && onAir}
            onPress={() => {
              setSection(item.id);
              if (!onDesk) {
                router.dismissTo('/yonetim');
              }
            }}
          />
        ))}
      </View>
    );
  }

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tabs.map((item) => {
        const focused = current === item.name;
        return (
          <TabButton
            key={item.name}
            label={item.label}
            icon={item.icon}
            iconActive={item.iconActive}
            focused={focused}
            onPress={() => {
              if (item.mode !== 'keep') {
                setMode(item.mode);
              }
              if (focused) {
                return;
              }
              if (state && navigateToTab) {
                const route = state.routes.find((entry) => entry.name === item.name);
                if (route) {
                  navigateToTab(route.key);
                }
                return;
              }
              const href = tabHrefs[item.name];
              if (href) {
                router.dismissTo(href);
              }
            }}
          />
        );
      })}
    </View>
  );
}

function TabButton({
  label,
  icon,
  iconActive,
  focused,
  dot,
  onPress,
}: {
  label: string;
  icon: IonName;
  iconActive: IonName;
  focused: boolean;
  dot?: boolean;
  onPress: () => void;
}) {
  const color = focused ? colors.primary : colors.tabInactive;
  return (
    <Pressable
      style={styles.tab}
      accessibilityRole="button"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={dot ? `${label}, yayın açık` : label}
      onPress={onPress}>
      <View>
        <Ionicons name={focused ? iconActive : icon} size={22} color={color} />
        {dot ? <View style={styles.dot} /> : null}
      </View>
      <Text style={[styles.label, { color, fontFamily: focused ? fonts.semibold : fonts.medium }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  dot: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  label: {
    fontSize: 11,
    textAlign: 'center',
  },
});
