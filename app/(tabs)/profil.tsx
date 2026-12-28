import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuctionStore } from '@/store/auctions';
import { useAuthStore } from '@/store/auth';
import { useBidStore } from '@/store/bids';
import { useLiveStore } from '@/store/live';
import { selectCartCount, useShopStore } from '@/store/shop';
import { useUiStore } from '@/store/ui';
import { ProfileAddresses } from '@/components/ProfileAddresses';
import { legalIds, legalTitles } from '@/data/legal';
import { colors, fonts } from '@/theme/tokens';

type IonName = ComponentProps<typeof Ionicons>['name'];

const links: { label: string; href: Href; icon: IonName }[] = [
  { label: 'Siparişlerim', href: '/siparislerim', icon: 'reader-outline' },
  { label: 'Paketlerim', href: '/paketlerim', icon: 'cube-outline' },
  { label: 'Favorilerim', href: '/favoriler', icon: 'heart-outline' },
  { label: 'Sepetim', href: '/sepet', icon: 'cart-outline' },
  { label: 'Bildirimler', href: '/bildirimler', icon: 'notifications-outline' },
  { label: 'Takiplerim', href: '/takipler', icon: 'heart-outline' },
  { label: 'Tekliflerim', href: '/teklifler', icon: 'hammer-outline' },
  { label: 'Hatırlatmalarım', href: '/hatirlatmalar', icon: 'alarm-outline' },
];

export default function ProfilScreen() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const logout = useAuthStore((state) => state.logout);
  const setMode = useUiStore((state) => state.setMode);
  const orders = useShopStore((state) => state.orders.length);
  const savedPackages = useShopStore((state) => state.savedPackages.length);
  const favorites = useShopStore((state) => state.favorites.length);
  const cartCount = useShopStore(selectCartCount);
  const watched = useAuctionStore((state) => state.watched.length);
  const lotBids = useAuctionStore((state) => state.lots.filter((lot) => lot.myBid != null).length);
  const liveReminded = useLiveStore((state) => state.reminded.length);
  const liveBids = useBidStore((state) => state.log.length);
  const auctionReminded = useAuctionStore((state) => state.reminded.length);
  const bidCount = lotBids + liveBids;
  const counts: Record<string, number> = {
    '/siparislerim': orders,
    '/paketlerim': savedPackages,
    '/favoriler': favorites,
    '/sepet': cartCount,
    '/takipler': watched,
    '/teklifler': bidCount,
    '/hatirlatmalar': liveReminded + auctionReminded,
  };
  const initial = (session?.name ?? 'T').trim().charAt(0).toLocaleUpperCase('tr');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Profilim</Text>
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.identity}>
          <Text style={styles.name}>{session?.name ?? 'Hesap'}</Text>
          <Text style={styles.meta}>
            {session?.isGuest ? 'Misafir olarak geziniyorsun.' : session?.email}
          </Text>
        </View>
      </View>

      <ProfileAddresses />

      {links.map((item) => (
        <Pressable
          key={item.label}
          style={styles.row}
          onPress={() => router.push(item.href)}
          accessibilityRole="button">
          <Ionicons name={item.icon} size={20} color={colors.primary} />
          <Text style={styles.rowLabel}>{item.label}</Text>
          {counts[String(item.href)] ? <Text style={styles.count}>{counts[String(item.href)]}</Text> : null}
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      ))}

      <Text style={styles.group}>Hesap ve yardım</Text>
      {session?.userId ? (
        <>
          <InfoRow label="Şifremi değiştir" onPress={() => router.push('/sifre')} />
          <InfoRow label="Hesabımı sil" onPress={() => router.push('/hesap-sil')} />
        </>
      ) : null}
      {legalIds.map((id) => (
        <InfoRow
          key={id}
          label={legalTitles[id]}
          onPress={() => router.push({ pathname: '/yasal/[belge]', params: { belge: id } })}
        />
      ))}

      <Pressable
        style={styles.logout}
        onPress={() => {
          setMode('shop');
          logout();
        }}
        accessibilityRole="button">
        <Text style={styles.logoutText}>{session?.isGuest ? 'Giriş ekranına dön' : 'Çıkış Yap'}</Text>
      </Pressable>
    </ScrollView>
  );
}

function InfoRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.info} onPress={onPress} accessibilityRole="button">
      <Text style={styles.infoText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: {
    marginTop: 18,
    marginBottom: 4,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  info: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  infoText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.text,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 28,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
    marginBottom: 16,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 16,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.white,
  },
  identity: {
    flex: 1,
  },
  name: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  meta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 8,
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  count: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },
  logout: {
    marginTop: 16,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.primary,
  },
});
