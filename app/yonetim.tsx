import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { LiveDesk } from '@/components/admin/LiveDesk';
import { LotsPanel } from '@/components/admin/LotsPanel';
import { MembersPanel } from '@/components/admin/MembersPanel';
import { OrdersPanel } from '@/components/admin/OrdersPanel';
import { PackagesPanel } from '@/components/admin/PackagesPanel';
import { ProductsPanel } from '@/components/admin/ProductsPanel';
import { ReportsPanel } from '@/components/admin/ReportsPanel';
import { RequestsPanel } from '@/components/admin/RequestsPanel';
import { SectionsPanel } from '@/components/admin/SectionsPanel';
import { ShopPanel } from '@/components/admin/ShopPanel';
import { OverlayFrame } from '@/components/OverlayFrame';
import { legalIds, legalTitles } from '@/data/legal';
import { adminEntry, adminMore } from '@/lib/adminSections';
import { loadManaged, type ManagedMember, type ManagedPackage } from '@/lib/manage';
import type { ManagedOrder } from '@/lib/orders';
import { useAuthStore } from '@/store/auth';
import { useLiveStore } from '@/store/live';
import { useUiStore } from '@/store/ui';
import { colors, fonts } from '@/theme/tokens';

// Yeni sipariş, yönetici ekrana dokunmadan da listeye düşer.
const refreshEvery = 20000;

export default function YonetimScreen() {
  const section = useUiStore((state) => state.adminSection);
  const setSection = useUiStore((state) => state.setAdminSection);
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [orders, setOrders] = useState<ManagedOrder[]>([]);
  const [packages, setPackages] = useState<ManagedPackage[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [liveOpened, setLiveOpened] = useState(section === 'canli');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const entry = adminEntry(section);
  const nested = adminMore.some((item) => item.id === section);

  if (section === 'canli' && !liveOpened) {
    setLiveOpened(true);
  }

  const reload = useCallback(async () => {
    const snapshot = await loadManaged();
    setMembers(snapshot.members);
    setOrders(snapshot.orders);
    setPackages(snapshot.packages);
    setNote(snapshot.note);
    setLoading(false);
  }, []);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    void reload();
    if (section !== 'siparisler') {
      return;
    }
    const timer = setInterval(() => void reload(), refreshEvery);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void reload();
      }
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [reload, section]);

  // Telefonun geri tuşu önce bir üst bölüme döner, uygulamayı hemen kapatmaz.
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (section === 'siparisler') {
        return false;
      }
      setSection(nested ? 'diger' : 'siparisler');
      return true;
    });
    return () => listener.remove();
  }, [nested, section, setSection]);

  return (
    <OverlayFrame>
      {/* Yayın sürerken başka bölüme geçilince yayın kapanmasın diye ekran gizlenir, kaldırılmaz. */}
      {liveOpened ? (
        <View style={[styles.fill, section !== 'canli' && styles.hidden]}>
          <LiveDesk visible={section === 'canli'} />
        </View>
      ) : null}
      {section === 'canli' ? null : (
        <ScrollView
          ref={scroll}
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={pulling}
              tintColor={colors.primary}
              colors={[colors.primary]}
              onRefresh={() => {
                setPulling(true);
                void reload().finally(() => setPulling(false));
              }}
            />
          }>
          {nested ? (
            <Pressable style={styles.back} onPress={() => setSection('diger')} accessibilityRole="button">
              <Ionicons name="chevron-back" size={18} color={colors.primary} />
              <Text style={styles.backText}>Diğer</Text>
            </Pressable>
          ) : null}
          <Text style={styles.title}>{entry.label}</Text>
          {entry.lead ? <Text style={styles.lead}>{entry.lead}</Text> : null}
          {note ? <Text style={styles.note}>{note}</Text> : null}
          {loading ? <ActivityIndicator color={colors.primary} /> : null}
          {!loading && section === 'siparisler' ? <OrdersPanel orders={orders} onReload={reload} /> : null}
          {section === 'urunler' ? <ProductsPanel /> : null}
          {section === 'mezatlar' ? <LotsPanel /> : null}
          {section === 'diger' ? <MoreList /> : null}
          {!loading && section === 'uyeler' ? <MembersPanel members={members} onReload={reload} /> : null}
          {section === 'talepler' ? <RequestsPanel /> : null}
          {!loading && section === 'paketler' ? <PackagesPanel packages={packages} onReload={reload} /> : null}
          {section === 'sikayetler' ? <ReportsPanel /> : null}
          {section === 'bolumler' ? <SectionsPanel /> : null}
          {section === 'magaza' ? <ShopPanel /> : null}
        </ScrollView>
      )}
    </OverlayFrame>
  );
}

function MoreList() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const logout = useAuthStore((state) => state.logout);
  const setSection = useUiStore((state) => state.setAdminSection);
  const onAir = useLiveStore((state) => state.onAir);
  const [warned, setWarned] = useState(false);

  return (
    <>
      {adminMore.map((item) => (
        <Pressable key={item.id} style={styles.row} onPress={() => setSection(item.id)} accessibilityRole="button">
          <Ionicons name={item.icon} size={20} color={colors.primary} />
          <Text style={styles.rowLabel}>{item.label}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      ))}
      <Text style={styles.group}>Hesap</Text>
      <Text style={styles.account}>
        {session?.name}
        {session?.email ? ` · ${session.email}` : ''}
      </Text>
      <InfoRow label="Bildirimler" onPress={() => router.push('/bildirimler')} />
      <InfoRow label="Şifremi değiştir" onPress={() => router.push('/sifre')} />
      {legalIds.map((id) => (
        <InfoRow
          key={id}
          label={legalTitles[id]}
          onPress={() => router.push({ pathname: '/yasal/[belge]', params: { belge: id } })}
        />
      ))}
      {warned ? <Text style={styles.note}>Canlı yayın açık. Çıkarsan müşterilere görüntü gitmez, yayını önce Canlı bölümünden bitir.</Text> : null}
      <Pressable
        style={styles.logout}
        onPress={() => {
          if (onAir && !warned) {
            setWarned(true);
            return;
          }
          setSection('siparisler');
          logout();
        }}
        accessibilityRole="button">
        <Text style={styles.logoutText}>{warned ? 'Yine de çık' : 'Çıkış Yap'}</Text>
      </Pressable>
    </>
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
  fill: {
    flex: 1,
    backgroundColor: colors.background,
  },
  hidden: {
    display: 'none',
  },
  content: {
    padding: 16,
    paddingBottom: 28,
  },
  back: {
    alignSelf: 'flex-start',
    minHeight: 36,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
    marginBottom: 6,
  },
  lead: {
    marginBottom: 14,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  note: {
    marginBottom: 12,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  row: {
    minHeight: 54,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  group: {
    marginTop: 18,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  account: {
    marginTop: 4,
    marginBottom: 4,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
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
  logout: {
    marginTop: 20,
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
