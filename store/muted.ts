import { create } from 'zustand';

import { kv } from '@/lib/kv';

// Sohbette gizlenen kişiler yalnız bu cihazda tutulur.
const mutedKey = 'turkopal.chat.muted';

function readMuted(): string[] {
  try {
    const value: unknown = JSON.parse(kv.get(mutedKey) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

type MutedState = {
  muted: string[];
  mute: (author: string) => void;
  clear: () => void;
};

export const useMutedStore = create<MutedState>((set, get) => ({
  muted: readMuted(),
  mute: (author) => {
    if (!author || get().muted.includes(author)) {
      return;
    }
    const muted = [...get().muted, author].slice(-200);
    kv.set(mutedKey, JSON.stringify(muted));
    set({ muted });
  },
  clear: () => {
    kv.remove(mutedKey);
    set({ muted: [] });
  },
}));
