import { create } from 'zustand';

import { legalVersion } from '@/data/legal';
import { readSession } from '@/lib/account';
import { supabase } from '@/lib/supabase';

// Mezat kuralları bir kez onaylanır, kaydı sunucuda durur.
type ConsentState = {
  userId: string | null;
  auction: boolean;
  refresh: () => Promise<void>;
  acceptAuction: () => Promise<boolean>;
};

export const useConsentStore = create<ConsentState>((set, get) => ({
  userId: null,
  auction: false,
  refresh: async () => {
    const userId = readSession()?.userId ?? null;
    if (get().userId !== userId) {
      set({ userId, auction: false });
    }
    if (!supabase || !userId || get().auction) {
      return;
    }
    const { data } = await supabase.from('legal_consents').select('doc').eq('doc', 'mezat').limit(1);
    if (readSession()?.userId === userId && data?.length) {
      set({ auction: true });
    }
  },
  acceptAuction: async () => {
    if (!supabase) {
      return false;
    }
    const { error } = await supabase.rpc('accept_terms', { p_doc: 'mezat', p_version: legalVersion });
    if (error) {
      return false;
    }
    set({ userId: readSession()?.userId ?? null, auction: true });
    return true;
  },
}));
