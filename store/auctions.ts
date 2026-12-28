import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { formatBid, readLot, type AuctionLot } from '@/data/auctions';
import { loadBag, ownerOf, patchBag, readSession } from '@/lib/account';
import { serverNow, syncClock } from '@/lib/clock';
import { cancelReminder, scheduleReminder } from '@/lib/notify';
import { supabase } from '@/lib/supabase';
import { useNoticeStore } from '@/store/notices';
import { useToastStore } from '@/store/toast';

export type LotBid = { name: string; amount: number; at: number; mine: boolean };

type LoadState = 'loading' | 'ready' | 'failed';

type AuctionState = {
  lots: AuctionLot[];
  load: LoadState;
  watched: string[];
  reminded: string[];
  refreshLots: () => Promise<void>;
  toggleWatch: (id: string) => void;
  placeBid: (id: string, amount: number) => Promise<string | null>;
  toggleReminder: (id: string) => void;
  hydrate: (input: { watched: string[]; reminded: string[] }) => void;
};

function initialAuction() {
  const session = readSession();
  const bag = session ? loadBag(ownerOf(session)) : null;
  return { watched: bag?.auctionWatched ?? [], reminded: bag?.auctionReminded ?? [] };
}

const initial = initialAuction();
const armingLots = new Set<string>();
const pollEvery = 4000;
let refreshing: Promise<void> | null = null;
let remindersRestored = false;

function findLot(id: string) {
  return useAuctionStore.getState().lots.find((lot) => lot.id === id);
}

function lotReminder(lot: AuctionLot, confirm: boolean, ask: boolean) {
  const wait = lot.startsAt - serverNow();
  return scheduleReminder({
    id: `lot-${lot.id}`,
    title: 'Hatırlatma kuruldu',
    body: `${lot.name} mezatı için hatırlatma kuruldu.`,
    at: wait > 0 ? Date.now() + wait : null,
    laterTitle: 'Mezat başladı',
    laterBody: `${lot.name} için teklif verebilirsin.`,
    confirm,
    ask,
    link: { screen: 'lot', id: lot.id },
  });
}

function restoreReminders() {
  if (remindersRestored) {
    return;
  }
  remindersRestored = true;
  for (const id of useAuctionStore.getState().reminded) {
    const lot = findLot(id);
    if (lot && lot.status === 'acik' && lot.startsAt > serverNow()) {
      void lotReminder(lot, false, false).catch(() => undefined);
    }
  }
}

function saveAuction() {
  const session = readSession();
  if (!session) {
    return;
  }
  const state = useAuctionStore.getState();
  patchBag(ownerOf(session), { auctionWatched: state.watched, auctionReminded: state.reminded });
}

function putLot(value: unknown) {
  const lot = readLot(value);
  if (lot) {
    useAuctionStore.setState((state) => ({ lots: state.lots.map((item) => (item.id === lot.id ? lot : item)) }));
  }
  return lot;
}

function refusal(reason: string | undefined, lot: AuctionLot | null) {
  switch (reason) {
    case 'dusuk':
      return lot
        ? `Güncel fiyat ${formatBid(lot.price)}. Teklif en az ${formatBid(lot.bidCount === 0 ? lot.opening : lot.price + lot.minRaise)} olmalı.`
        : 'Teklif düşük kaldı.';
    case 'yuksek':
      return 'Bu artış çok yüksek. Tutarı kontrol et.';
    case 'seninki':
      return 'En yüksek teklif zaten sende.';
    case 'hizli':
      return 'Çok hızlı teklif verdin. Bir saniye sonra tekrar dene.';
    case 'bitti':
      return 'Bu mezat bitti.';
    case 'baslamadi':
      return 'Bu mezat henüz başlamadı.';
    case 'adres':
      return 'Teklif vermeden önce profilinden telefon ve teslimat adresi ekle.';
    case 'kural':
      return 'Teklif vermeden önce mezat kurallarını onayla.';
    case 'engelli':
      return 'Hesabın mezatlara kapatıldı. İletişim sayfasından bize yaz.';
    case 'yonetici':
      return 'Yönetici hesabı kendi mezadına teklif veremez.';
    default:
      return 'Teklif gönderilemedi. İnternetini kontrol edip tekrar dene.';
  }
}

export const useAuctionStore = create<AuctionState>((set, get) => ({
  lots: [],
  load: 'loading',
  watched: initial.watched,
  reminded: initial.reminded,
  refreshLots: () => {
    refreshing ??= (async () => {
      const askedAt = Date.now();
      const { data, error } = supabase
        ? await supabase.rpc('list_lots')
        : { data: null, error: new Error('Sunucu bağlantısı yok.') };
      const result = data as { now?: number; lots?: unknown[] } | null;
      if (error || !Array.isArray(result?.lots)) {
        set((state) => ({ load: state.lots.length > 0 ? state.load : 'failed' }));
        return;
      }
      if (typeof result.now === 'number') {
        syncClock(result.now, askedAt);
      }
      const won = new Set(get().lots.flatMap((lot) => (lot.orderId ? [lot.id] : [])));
      const known = get().load === 'ready';
      const lots = result.lots.flatMap((item) => readLot(item) ?? []);
      set({ lots, load: 'ready' });
      restoreReminders();
      if (known && lots.some((lot) => lot.orderId && !won.has(lot.id))) {
        void useNoticeStore.getState().refresh();
      }
    })()
      .catch(() => set((state) => ({ load: state.lots.length > 0 ? state.load : 'failed' })))
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  },
  toggleWatch: (id) => {
    set((state) => ({
      watched: state.watched.includes(id)
        ? state.watched.filter((item) => item !== id)
        : [...state.watched, id],
    }));
    saveAuction();
  },
  placeBid: async (id, amount) => {
    const session = readSession();
    if (!supabase || !session?.userId) {
      return 'Teklif vermek için hesabına giriş yap.';
    }
    const { data, error } = await supabase.rpc('place_lot_bid', { p_lot_id: id, p_amount: amount });
    const result = data as { ok?: boolean; reason?: string; lot?: unknown } | null;
    if (error || !result) {
      return error?.message.includes('yetkisiz') || error?.code === '42501'
        ? 'Oturumun kapanmış. Çıkış yapıp yeniden giriş yap.'
        : refusal(undefined, null);
    }
    const lot = putLot(result.lot);
    if (!result.ok) {
      return refusal(result.reason, lot);
    }
    useToastStore.getState().show(`Teklifin alındı: ${formatBid(amount)}`);
    useNoticeStore.getState().push({
      title: 'Teklifin alındı',
      body: `${lot?.name ?? 'Lot'} için teklifin ${formatBid(amount)}.`,
      link: { screen: 'lot', id },
    });
    return null;
  },
  toggleReminder: (id) => {
    const lot = findLot(id);
    if (!lot) {
      return;
    }
    if (get().reminded.includes(id)) {
      set((state) => ({ reminded: state.reminded.filter((item) => item !== id) }));
      saveAuction();
      void cancelReminder(`lot-${id}`);
      return;
    }
    if (armingLots.has(id)) {
      return;
    }
    armingLots.add(id);
    void lotReminder(lot, true, true)
      .catch(() => false)
      .then((ok) => {
        armingLots.delete(id);
        if (!ok) {
          useToastStore.getState().show('Bildirim izni olmadan hatırlatma kurulamıyor.');
          return;
        }
        if (get().reminded.includes(id)) {
          return;
        }
        set((state) => ({ reminded: [...state.reminded, id] }));
        saveAuction();
        useNoticeStore.getState().push({
          title: 'Hatırlatma kuruldu',
          body: `${lot.name} başlayınca haber vereceğiz.`,
          link: { screen: 'lot', id },
        });
      });
  },
  hydrate: (input) => {
    remindersRestored = false;
    set({ watched: input.watched, reminded: input.reminded });
    // Üye değişince "en yüksek teklif sende" bilgisi de değişir.
    void get().refreshLots();
  },
}));

export async function pullLotBids(id: string): Promise<LotBid[] | null> {
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase.rpc('lot_bid_list', { p_lot_id: id });
  return error || !Array.isArray(data) ? null : (data as LotBid[]);
}

// Mezat ekranı açıkken fiyatlar birkaç saniyede bir tazelenir, ekran kapanınca durur.
export function useLotFeed() {
  useFocusEffect(
    useCallback(() => {
      const refresh = () => {
        if (AppState.currentState !== 'background') {
          void useAuctionStore.getState().refreshLots();
        }
      };
      refresh();
      const timer = setInterval(refresh, pollEvery);
      return () => clearInterval(timer);
    }, []),
  );
}
