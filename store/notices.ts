import { create } from 'zustand';

import { cacheBag, loadBag, ownerOf, patchBag, pullNotices, readSession, type BagNotice, type NoticeLink } from '@/lib/account';

export type Notice = BagNotice;

type NoticeState = {
  notices: Notice[];
  push: (input: { title: string; body: string; link?: NoticeLink }) => void;
  markAllRead: () => void;
  refresh: () => Promise<void>;
  hydrate: (notices: Notice[]) => void;
};

function initialNotices() {
  const session = readSession();
  const bag = session ? loadBag(ownerOf(session)) : null;
  return bag?.notices ?? welcomeNotices();
}

export function welcomeNotices(): Notice[] {
  return [
    {
      id: 'hosgeldin',
      title: 'TURKOPAL’e hoş geldin',
      body: 'Doğal taşları keşfet, paketini oluştur, mezatlara göz at.',
      at: Date.now() - 1000 * 60 * 45,
      read: false,
      link: { screen: 'magaza' },
    },
  ];
}

function saveNotices() {
  const session = readSession();
  if (!session) {
    return;
  }
  patchBag(ownerOf(session), { notices: useNoticeStore.getState().notices });
}

export const useNoticeStore = create<NoticeState>((set) => ({
  notices: initialNotices(),
  push: (input) => {
    set((state) => ({
      notices: [
        {
          id: `n-${Date.now()}`,
          title: input.title,
          body: input.body,
          at: Date.now(),
          read: false,
          link: input.link,
        },
        ...state.notices,
      ],
    }));
    saveNotices();
  },
  markAllRead: () => {
    set((state) => ({
      notices: state.notices.map((item) => ({ ...item, read: true })),
    }));
    saveNotices();
  },
  refresh: async () => {
    const userId = readSession()?.userId;
    if (!userId) {
      return;
    }
    const notices = await pullNotices(userId, useNoticeStore.getState().notices);
    if (!notices || readSession()?.userId !== userId) {
      return;
    }
    set({ notices });
    cacheBag(userId, { notices });
  },
  hydrate: (notices) => set({ notices }),
}));

export function selectUnread(state: NoticeState) {
  return state.notices.some((item) => !item.read);
}
