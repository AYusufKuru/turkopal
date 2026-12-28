import { create } from 'zustand';

import type { AdminSection } from '@/lib/adminSections';
import { kv } from '@/lib/kv';

export type NavMode = 'shop' | 'auction';

type UiState = {
  mode: NavMode;
  setMode: (mode: NavMode) => void;
  // Yönetim ekranında açık olan bölüm
  adminSection: AdminSection;
  setAdminSection: (section: AdminSection) => void;
};

const modeKey = 'turkopal.mode';

export function modeFromPath(pathname: string): NavMode | null {
  if (
    pathname.includes('canli-mezat') ||
    pathname.includes('sureli-mezat') ||
    pathname.startsWith('/lot') ||
    pathname.startsWith('/yayin') ||
    pathname.startsWith('/teklifler') ||
    pathname.startsWith('/takipler') ||
    pathname.startsWith('/hatirlatmalar')
  ) {
    return 'auction';
  }
  if (
    pathname === '/' ||
    pathname.includes('/ara') ||
    pathname.includes('siparislerim') ||
    pathname.includes('magaza') ||
    pathname.includes('ozel-tasarim') ||
    pathname.includes('paket') ||
    pathname.includes('yonetim')
  ) {
    return 'shop';
  }
  return null;
}

function initialMode(): NavMode {
  const pathname = typeof window !== 'undefined' ? window.location?.pathname : undefined;
  if (pathname) {
    const fromPath = modeFromPath(pathname);
    if (fromPath) {
      return fromPath;
    }
  }
  return kv.get(modeKey) === 'auction' ? 'auction' : 'shop';
}

export const useUiStore = create<UiState>((set) => ({
  mode: initialMode(),
  setMode: (mode) => {
    kv.set(modeKey, mode);
    set({ mode });
  },
  adminSection: 'siparisler',
  setAdminSection: (adminSection) => set({ adminSection }),
}));
