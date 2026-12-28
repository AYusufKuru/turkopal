import { readLot, type AuctionCategory, type AuctionLot } from '@/data/auctions';
import { adminCall } from '@/lib/adminCall';

export type AdminBid = { id: number; name: string; amount: number; at: number; cancelled: boolean };
export type AdminLot = AuctionLot & { active: boolean; bids: AdminBid[]; scheduled: boolean };

export type LotFields = {
  lotNo: string;
  name: string;
  weight: string;
  category: AuctionCategory;
  description: string;
  opening: string;
  minRaise: string;
  startsAt: number | null;
  endsAt: number | null;
  publish: boolean;
  imagePath?: string;
};

export async function listAdminLots(): Promise<{ lots: AdminLot[]; message: string | null }> {
  const { data, message } = await adminCall<Record<string, unknown>[]>('admin_list_lots');
  if (!Array.isArray(data)) {
    return { lots: [], message: message ?? 'Mezatlar sunucudan alınamadı. Tekrar dene.' };
  }
  const lots = data.flatMap((row) => {
    const lot = readLot(row);
    return lot
      ? [
          {
            ...lot,
            active: row.active !== false,
            scheduled: row.startsAt != null && row.endsAt != null,
            bids: Array.isArray(row.bids) ? (row.bids as AdminBid[]) : [],
          },
        ]
      : [];
  });
  return { lots, message: null };
}

export async function saveLot(id: string | null, fields: LotFields) {
  return (await adminCall('admin_save_lot', { p_id: id, p_fields: fields })).message;
}

export async function cancelLot(id: string) {
  return (await adminCall('admin_cancel_lot', { p_id: id })).message;
}

export async function setLotActive(id: string, active: boolean) {
  return (await adminCall('admin_set_lot_active', { p_id: id, p_active: active })).message;
}

export async function cancelLotBid(id: number) {
  return (await adminCall('admin_cancel_bid', { p_bid_id: id })).message;
}
