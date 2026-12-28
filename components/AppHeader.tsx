import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { selectUnread, useNoticeStore } from '@/store/notices';
import { selectCartCount, useShopStore } from '@/store/shop';
import { useAuthStore } from '@/store/auth';
import { useUiStore } from '@/store/ui';
import { isAdminSession } from '@/lib/admin';
import { frameWidth } from '@/theme/layout';
import { colors, fonts } from '@/theme/tokens';

type IonName = ComponentProps<typeof Ionicons>['name'];

const menuLinks: { label: string; href: Href; icon: IonName }[] = [
  { label: 'Doğal Taş Mağazası', href: '/magaza', icon: 'bag-handle-outline' },
  { label: 'Özel Tasarımlar', href: '/ozel-tasarimlar', icon: 'diamond-outline' },
  { label: 'Kendi Tasarımını Oluştur', href: '/paket', icon: 'cube-outline' },
  { label: 'Paketlerim', href: '/paketlerim', icon: 'albums-outline' },
  { label: 'Siparişlerim', href: '/siparislerim', icon: 'reader-outline' },
  { label: 'Profilim', href: '/profil', icon: 'person-outline' },
  { label: 'Bildirimler', href: '/bildirimler', icon: 'notifications-outline' },
  { label: 'Takiplerim', href: '/takipler', icon: 'heart-outline' },
  { label: 'Tekliflerim', href: '/teklifler', icon: 'hammer-outline' },
  { label: 'Hatırlatmalarım', href: '/hatirlatmalar', icon: 'alarm-outline' },
];

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const cartCount = useShopStore(selectCartCount);
  const favoriteCount = useShopStore((state) => state.favorites.length);
  const unread = useNoticeStore(selectUnread);
  const session = useAuthStore((state) => state.session);
  const setMode = useUiStore((state) => state.setMode);
  const [menuOpen, setMenuOpen] = useState(false);
  const admin = isAdminSession(session);
  const isHome = pathname === '/' || pathname === '';
  const isDesk = pathname.startsWith('/yonetim');

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    setMode('shop');
    router.navigate(admin ? '/yonetim' : '/');
  };

  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <View style={[styles.side, styles.sideLeft]}>
          {isDesk ? null : isHome ? (
            <Pressable
              style={styles.iconButton}
            accessibilityRole="button"
              onPress={() => setMenuOpen(true)}
              accessibilityLabel="Menü">
              <Ionicons name="menu" size={26} color={colors.text} />
            </Pressable>
          ) : (
            <Pressable
              style={styles.iconButton}
            accessibilityRole="button"
              onPress={goBack}
              accessibilityLabel="Geri">
              <Ionicons name="chevron-back" size={26} color={colors.text} />
            </Pressable>
          )}
        </View>

        <View style={styles.logoWrap} pointerEvents="none">
          <View style={styles.logoRow}>
            <Text style={styles.logo}>TURKOPAL</Text>
            <Text style={styles.mark}>®</Text>
          </View>
        </View>

        <View style={[styles.side, styles.sideRight]}>
          {isHome || isDesk ? (
            <Pressable
              style={styles.iconButton}
            accessibilityRole="button"
              onPress={() => router.push('/bildirimler')}
              accessibilityLabel="Bildirimler">
              <Ionicons name="notifications-outline" size={23} color={colors.text} />
              {unread ? <View style={styles.dot} /> : null}
            </Pressable>
          ) : admin ? null : (
            <Pressable
              style={styles.iconButton}
            accessibilityRole="button"
              onPress={() => {
                if (!pathname.includes('favoriler')) {
                  router.push('/favoriler');
                }
              }}
              accessibilityLabel={favoriteCount > 0 ? `Favoriler, ${favoriteCount}` : 'Favoriler'}>
              <Ionicons
                name={favoriteCount > 0 ? 'heart' : 'heart-outline'}
                size={23}
                color={favoriteCount > 0 ? colors.primary : colors.text}
              />
              {favoriteCount > 0 ? (
                <View style={[styles.badge, styles.favoriteBadge]}>
                  <Text style={styles.badgeText}>{favoriteCount}</Text>
                </View>
              ) : null}
            </Pressable>
          )}
          {admin ? null : (
          <Pressable
            style={styles.iconButton}
            accessibilityRole="button"
            onPress={() => {
              if (!pathname.includes('sepet')) {
                router.push('/sepet');
              }
            }}
            accessibilityLabel="Sepet">
            <Ionicons name="cart-outline" size={23} color={colors.text} />
            {cartCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{cartCount}</Text>
              </View>
            ) : null}
          </Pressable>
          )}
        </View>
      </View>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.modal}>
          <View style={styles.menuFrame}>
            <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} accessibilityRole="button" accessibilityLabel="Kapat" />
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>Menü</Text>
              {menuLinks.map((item) => (
                <Pressable
                  key={item.label}
                  style={styles.menuItem}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push(item.href);
                  }}
                  accessibilityRole="button">
                  <Ionicons name={item.icon} size={20} color={colors.primary} />
                  <Text style={styles.menuLabel}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
  },
  row: {
    height: 56,
    justifyContent: 'center',
  },
  side: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 1,
  },
  sideLeft: {
    left: 4,
  },
  sideRight: {
    right: 4,
  },
  iconButton: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  logo: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: 2,
    color: colors.primary,
  },
  mark: {
    fontFamily: fonts.display,
    fontSize: 10,
    color: colors.primary,
    marginTop: 2,
    marginLeft: 1,
  },
  dot: {
    position: 'absolute',
    top: 10,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteBadge: {
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  badgeText: {
    color: colors.white,
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 12,
  },
  modal: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.canvas,
  },
  menuFrame: {
    flex: 1,
    width: '100%',
    maxWidth: frameWidth,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20,10,12,0.45)',
  },
  sheet: {
    width: 280,
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: 28,
    paddingHorizontal: 18,
  },
  sheetTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.text,
    marginBottom: 12,
  },
  menuItem: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuLabel: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
});
