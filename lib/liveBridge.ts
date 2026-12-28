import { noLiveItem, type LiveChatMessage, type LiveItem } from '@/data/live';

export type LiveSnap = {
  price: number;
  messages: LiveChatMessage[];
  itemName: string;
  soldId: string;
  item: LiveItem;
};

let readLive: () => LiveSnap = () => ({ price: 0, messages: [], itemName: '', soldId: '', item: noLiveItem });
let applyLive: (room: LiveSnap) => void = () => {};
let applyAir: (on: boolean) => void = () => {};

export function registerLiveBridge(bridge: {
  read: () => LiveSnap;
  apply: (room: LiveSnap) => void;
  applyAir: (on: boolean) => void;
}) {
  readLive = bridge.read;
  applyLive = bridge.apply;
  applyAir = bridge.applyAir;
}

export function readLiveRoom() {
  return readLive();
}

export function pushLiveRoom(room: LiveSnap) {
  applyLive(room);
}

export function pushLiveAir(on: boolean) {
  applyAir(on);
}
