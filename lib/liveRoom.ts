import { liveRoomId, noLiveItem, type LiveChatMessage } from '@/data/live';
import { adminCall } from '@/lib/adminCall';
import { pushLiveAir, pushLiveRoom, readLiveRoom, type LiveSnap } from '@/lib/liveBridge';
import { kv } from '@/lib/kv';
import { supabase } from '@/lib/supabase';

// Fiyat, ürün ve sohbet yalnız live_room satırından okunur. Cihazlar birbirine durum yollamaz,
// çünkü herkese açık bir kanaldan gelen fiyatın doğruluğu bilinemez.

let roomReady = false;
const roomKey = 'turkopal.live.room';
const roomColumns = 'price, messages, on_air, item_name, sold_id, opening, item_about, image_path, image_key';

type RoomRow = {
  price?: number | string | null;
  messages?: unknown;
  on_air?: unknown;
  item_name?: unknown;
  sold_id?: unknown;
  opening?: unknown;
  item_about?: unknown;
  image_path?: unknown;
  image_key?: unknown;
};

type LiveRoomResult = RoomRow & {
  accepted?: boolean;
  reason?: unknown;
};

function snapOf(row: RoomRow): LiveSnap | null {
  if (row.price === undefined || row.price === null || !Number.isFinite(Number(row.price))) {
    return null;
  }
  return {
    price: Number(row.price),
    messages: normalizeLiveMessages(row.messages),
    itemName: typeof row.item_name === 'string' ? row.item_name : '',
    soldId: typeof row.sold_id === 'string' ? row.sold_id : '',
    item: {
      opening: Number(row.opening) || 0,
      about: typeof row.item_about === 'string' ? row.item_about : '',
      imagePath: typeof row.image_path === 'string' ? row.image_path : '',
      imageKey: typeof row.image_key === 'string' ? row.image_key : '',
    },
  };
}

export function cachedLiveRoom(): LiveSnap | null {
  const raw = kv.get(roomKey);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<LiveSnap>;
    return snapOf({
      price: parsed.price,
      messages: parsed.messages,
      item_name: parsed.itemName,
      sold_id: parsed.soldId,
      opening: parsed.item?.opening,
      item_about: parsed.item?.about,
      image_path: parsed.item?.imagePath,
      image_key: parsed.item?.imageKey,
    });
  } catch {
    return null;
  }
}

export function liveRoomReady() {
  return roomReady;
}

function applyRow(row: RoomRow) {
  const room = snapOf(row);
  if (!room) {
    return;
  }
  roomReady = true;
  pushLiveRoom(room);
  kv.set(roomKey, JSON.stringify(readLiveRoom()));
  if (typeof row.on_air === 'boolean') {
    pushLiveAir(row.on_air);
  }
}

export function watchLiveRoom() {
  const client = supabase;
  if (!client) {
    return () => {};
  }

  let stopped = false;

  const load = async () => {
    const { data, error } = await client.from('live_room').select(roomColumns).eq('lot_id', liveRoomId).maybeSingle();
    if (stopped || error || !data) {
      return;
    }
    applyRow(data as RoomRow);
  };

  void load();
  const timer = setInterval(() => {
    void load();
  }, 2000);

  const changes = client
    .channel(`turkopal-live-db-${liveRoomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'live_room', filter: `lot_id=eq.${liveRoomId}` },
      (payload) => {
        if (!stopped) {
          applyRow(payload.new as RoomRow);
        }
      },
    )
    .subscribe();

  return () => {
    stopped = true;
    clearInterval(timer);
    void client.removeChannel(changes);
  };
}

export type LivePrep = {
  name: string;
  about: string;
  opening: string;
  imagePath?: string;
  productId?: string;
  showId?: string;
};

// Yayını hazırlanan ürünle açar. Hata olursa ekranda gösterilecek mesajı döner.
export async function startLive(fields: LivePrep) {
  const { data, message } = await adminCall('start_live', { p_fields: fields });
  if (message) {
    return message;
  }
  pushLiveRoom({ price: 0, messages: [], itemName: '', soldId: '', item: noLiveItem });
  applyRow(data as RoomRow);
  pushLiveAir(true);
  return null;
}

export async function stopLive() {
  const { message } = await adminCall('set_live_broadcast', { next_on: false });
  if (!message) {
    pushLiveAir(false);
  }
  return message;
}

async function callRoom(name: string, args?: Record<string, unknown>) {
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase.rpc(name, args);
  if (error || !data) {
    return null;
  }
  const result = data as LiveRoomResult;
  applyRow(result);
  return { accepted: result.accepted === true, reason: typeof result.reason === 'string' ? result.reason : '' };
}

export async function sendLiveMessage(note: string) {
  const text = note.trim().replace(/\s+/g, ' ').slice(0, 120);
  return text ? callRoom('send_live_message', { note: text }) : null;
}

export async function openLiveItem(label: string, opening: number) {
  const text = label.trim().replace(/\s+/g, ' ').slice(0, 80);
  return text ? callRoom('open_live_item', { label: text, p_opening: opening }) : null;
}

export async function sellLiveItem() {
  return callRoom('sell_live_item');
}

export async function undoLiveBid() {
  return callRoom('undo_live_bid');
}

export async function reportLiveMessage(messageId: string, reason: string) {
  if (!supabase) {
    return false;
  }
  const { data, error } = await supabase.rpc('report_live_message', { p_message_id: messageId, p_reason: reason });
  return !error && data === true;
}

export async function sendLiveBid(amount: number) {
  return callRoom('place_live_bid', { lot: liveRoomId, next_price: amount });
}

export function normalizeLiveMessages(value: unknown): LiveChatMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return [];
    }
    const row = item as Partial<LiveChatMessage>;
    if (typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.body !== 'string') {
      return [];
    }
    return [{ id: row.id, name: row.name, body: row.body, by: typeof row.by === 'string' ? row.by : '' }];
  });
}
