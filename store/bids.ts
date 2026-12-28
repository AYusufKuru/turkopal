import { create } from 'zustand';

import { loadBag, ownerOf, patchBag, readSession, type BidEntry } from '@/lib/account';

// Canlı yayında verilen teklifler. Süreli mezat teklifleri sunucudan lot ile birlikte gelir.
type BidState = {
  log: BidEntry[];
  append: (entry: Omit<BidEntry, 'at' | 'kind'>) => void;
  hydrate: (log: BidEntry[]) => void;
};

function liveOnly(log: BidEntry[]) {
  return log.filter((entry) => entry.kind === 'live');
}

function initialLog() {
  const session = readSession();
  const bag = session ? loadBag(ownerOf(session)) : null;
  return liveOnly(bag?.bidLog ?? []);
}

export const useBidStore = create<BidState>((set, get) => ({
  log: initialLog(),
  append: (entry) => {
    const next: BidEntry[] = [{ ...entry, kind: 'live' as const, at: Date.now() }, ...get().log].slice(0, 40);
    set({ log: next });
    const session = readSession();
    if (!session) {
      return;
    }
    patchBag(ownerOf(session), { bidLog: next });
  },
  hydrate: (log) => set({ log: liveOnly(log) }),
}));
