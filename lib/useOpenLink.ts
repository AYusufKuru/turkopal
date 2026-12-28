import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import type { NoticeLink } from '@/lib/account';
import { isAdminSession } from '@/lib/admin';
import { linkHref, linkSection } from '@/lib/links';
import { useAuthStore } from '@/store/auth';
import { useUiStore } from '@/store/ui';

export function useOpenLink() {
  const router = useRouter();
  return useCallback(
    (link: NoticeLink) => {
      if (isAdminSession(useAuthStore.getState().session)) {
        useUiStore.getState().setAdminSection(linkSection(link));
        router.dismissTo('/yonetim');
        return;
      }
      router.push(linkHref(link));
    },
    [router],
  );
}
