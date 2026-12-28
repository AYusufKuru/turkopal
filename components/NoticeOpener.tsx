import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { readLink } from '@/lib/links';
import { useOpenLink } from '@/lib/useOpenLink';

// Telefona gelen bildirime dokununca ilgili sayfayı açar.
export function NoticeOpener() {
  const openLink = useOpenLink();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!response) {
      return;
    }
    const link = readLink(response.notification.request.content.data?.link);
    Notifications.clearLastNotificationResponse();
    if (link) {
      openLink(link);
    }
  }, [openLink, response]);

  return null;
}
