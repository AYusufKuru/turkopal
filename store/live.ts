import { create } from 'zustand';

import { formatBid } from '@/data/auctions';
import { getLiveShow, liveRoomId, noLiveItem, type LiveChatMessage, type LiveItem } from '@/data/live';
import { loadBag, ownerOf, patchBag, readSession } from '@/lib/account';
import { registerLiveBridge, type LiveSnap } from '@/lib/liveBridge';
import { cachedLiveRoom, liveRoomReady, sendLiveBid } from '@/lib/liveRoom';
import { cancelReminder, scheduleReminder } from '@/lib/notify';
import { formatWhen } from '@/lib/when';
import { useBidStore } from '@/store/bids';
import { useNoticeStore } from '@/store/notices';
import { useToastStore } from '@/store/toast';

type LiveState = {
  price: number;
  messages: LiveChatMessage[];
  itemName: string;
  soldId: string;
  item: LiveItem;
  reminded: string[];
  onAir: boolean;
  placeBid: (amount: number) => Promise<void>;
  toggleReminder: (id: string, name: string) => void;
  hydrate: (input: { reminded: string[] }) => void;
  applyShared: (room: LiveSnap) => void;
  setOnAir: (on: boolean) => void;
};

function initialLive() {
  const session = readSession();
  const bag = session ? loadBag(ownerOf(session)) : null;
  const shared = cachedLiveRoom();
  return {
    price: shared?.itemName ? shared.price : 0,
    messages: shared?.itemName ? shared.messages : [],
    itemName: shared?.itemName ?? '',
    soldId: shared?.soldId ?? '',
    item: shared?.itemName ? shared.item : noLiveItem,
    reminded: bag?.liveReminded ?? [],
  };
}

const initial = initialLive();
const armingLive = new Set<string>();

function liveReminder(id: string, name: string, confirm: boolean, ask: boolean) {
  const show = getLiveShow(id);
  return scheduleReminder({
    id: `live-${id}`,
    title: 'Hatırlatma kuruldu',
    body: show?.startsAt ? `${name} yayını: ${formatWhen(show.startsAt)}.` : `${name} yayını için hatırlatma kuruldu.`,
    at: show?.startsAt ?? null,
    laterTitle: 'Canlı mezat başlıyor',
    laterBody: `${name} yayını başlamak üzere.`,
    confirm,
    ask,
    link: { screen: 'canli' },
  });
}

export function restoreLiveReminders() {
  for (const id of useLiveStore.getState().reminded) {
    const show = getLiveShow(id);
    if (!show?.startsAt || show.startsAt < Date.now()) {
      continue;
    }
    void liveReminder(id, show.name, false, false);
  }
}

function saveLive() {
  const session = readSession();
  if (!session) {
    return;
  }
  patchBag(ownerOf(session), { liveReminded: useLiveStore.getState().reminded });
}

// İlk teklif başlangıç fiyatından verilebilir, sonrakiler en az 101 TL artırır.
export function leastBid(price: number, opening: number) {
  return price === 0 && opening > 0 ? opening : price + 101;
}

const bidRefusal: Record<string, string> = {
  kapali: 'Bu ürün için teklif şu an kapalı.',
  yuksek: 'Bu artış çok yüksek. Tutarı kontrol et.',
  hizli: 'Çok hızlı teklif verdin. Bir saniye sonra tekrar dene.',
  seninki: 'En yüksek teklif zaten sende.',
  adres: 'Teklif vermeden önce profilinden telefon ve adres ekle.',
  kural: 'Teklif vermeden önce mezat kurallarını onayla.',
  engelli: 'Hesabın mezatlara kapatıldı. İletişim sayfasından bize yaz.',
  yonetici: 'Yönetici hesabı kendi mezadına teklif veremez.',
};

export const useLiveStore = create<LiveState>((set, get) => ({
  price: initial.price,
  messages: initial.messages,
  itemName: initial.itemName,
  soldId: initial.soldId,
  item: initial.item,
  reminded: initial.reminded,
  onAir: false,
  placeBid: async (amount) => {
    const session = readSession();
    if (!session?.userId || !get().itemName) {
      return;
    }
    const least = leastBid(get().price, get().item.opening);
    if (amount < least) {
      useToastStore.getState().show(`En az ${formatBid(least)} teklif verebilirsin.`);
      return;
    }
    const itemName = get().itemName;
    const result = await sendLiveBid(amount);
    const show = useToastStore.getState().show;
    if (!result) {
      show('Teklif gönderilemedi. İnternetini kontrol edip tekrar dene.');
      return;
    }
    if (!result.accepted) {
      show(bidRefusal[result.reason] ?? `Bu teklif yetişmedi. Güncel fiyat ${formatBid(get().price)}.`);
      return;
    }
    useBidStore.getState().append({ id: liveRoomId, amount, title: itemName });
    useNoticeStore.getState().push({
      title: 'Teklifin alındı',
      body: `${itemName || 'Canlı ürün'} için canlı teklifin ${formatBid(amount)}.`,
      link: { screen: 'canli' },
    });
  },
  toggleReminder: (id, name) => {
    const active = get().reminded.includes(id);
    if (active) {
      set((state) => ({ reminded: state.reminded.filter((item) => item !== id) }));
      saveLive();
      void cancelReminder(`live-${id}`);
      return;
    }
    if (armingLive.has(id)) {
      return;
    }
    armingLive.add(id);
    void liveReminder(id, name, true, true).catch(() => false).then((ok) => {
      armingLive.delete(id);
      if (!ok || useLiveStore.getState().reminded.includes(id)) {
        if (!ok) {
          useToastStore.getState().show('Bildirim izni olmadan hatırlatma kurulamıyor.');
        }
        return;
      }
      useLiveStore.setState((state) => ({ reminded: [...state.reminded, id] }));
      saveLive();
      useNoticeStore.getState().push({
        title: 'Hatırlatma kuruldu',
        body: `${name} yayını başlamak üzereyken haber vereceğiz.`,
        link: { screen: 'yayin', id },
      });
    });
  },
  hydrate: (input) =>
    set(
      liveRoomReady()
        ? { reminded: input.reminded }
        : {
            price: 0,
            messages: [],
            itemName: '',
            soldId: '',
            item: noLiveItem,
            reminded: input.reminded,
          },
    ),
  applyShared: (room) => {
    const current = get();
    const sameTail =
      current.messages.at(-1)?.id === room.messages.at(-1)?.id && current.messages.length === room.messages.length;
    if (
      current.price === room.price &&
      current.itemName === room.itemName &&
      current.soldId === room.soldId &&
      current.item.opening === room.item.opening &&
      current.item.about === room.item.about &&
      current.item.imagePath === room.item.imagePath &&
      current.item.imageKey === room.item.imageKey &&
      sameTail
    ) {
      return;
    }
    set({
      price: room.price,
      messages: room.messages,
      itemName: room.itemName,
      soldId: room.soldId,
      item: room.item,
    });
  },
  setOnAir: (onAir) => {
    if (get().onAir === onAir) {
      return;
    }
    set({ onAir });
  },
}));

registerLiveBridge({
  read: () => {
    const state = useLiveStore.getState();
    return {
      price: state.price,
      messages: state.messages,
      itemName: state.itemName,
      soldId: state.soldId,
      item: state.item,
    };
  },
  apply: (room) => useLiveStore.getState().applyShared(room),
  applyAir: (onAir) => useLiveStore.getState().setOnAir(onAir),
});
