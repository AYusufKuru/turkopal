import { useDirectoryStore } from '@/store/directory';
import { useAuctionStore } from '@/store/auctions';
import { useNoticeStore } from '@/store/notices';
import { useSettingsStore } from '@/store/settings';
import { useShopStore } from '@/store/shop';

// Sipariş, bildirim, ürün, mezat, yayın ve mağaza bilgilerini sunucudan tazeler.
export async function refreshFromServer() {
  await Promise.all([
    useSettingsStore.getState().refresh(),
    useDirectoryStore.getState().refreshProducts(),
    useDirectoryStore.getState().refreshLiveRecords(),
    useAuctionStore.getState().refreshLots(),
    useShopStore.getState().refreshOrders(),
    useNoticeStore.getState().refresh(),
  ]);
}
