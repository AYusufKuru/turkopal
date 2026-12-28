import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { NoticeLink } from '@/lib/account';
import { kv } from '@/lib/kv';

const askedKey = 'turkopal.notify.asked';
const channelId = 'hatirlatma';
const webTimers = new Map<string, ReturnType<typeof setTimeout>>();

type WebNotificationApi = {
  permission: string;
  requestPermission: () => Promise<string>;
  new (title: string, options?: { body?: string }): unknown;
};

export type ReminderInput = {
  id: string;
  title: string;
  body: string;
  at: number | null;
  laterTitle: string;
  laterBody: string;
  confirm: boolean;
  ask: boolean;
  link?: NoticeLink;
};

function webNotification() {
  const host = globalThis as { Notification?: WebNotificationApi };
  return host.Notification ?? null;
}

export async function ensureChannel() {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Hatırlatmalar',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
      vibrationPattern: [0, 250, 250, 250],
    });
  } catch {
    // Expo Go kanalı kaydeder, sonra boş alanları okurken sözü reddeder.
  }
}

function showWeb(title: string, body: string) {
  const api = webNotification();
  if (!api || api.permission !== 'granted') {
    return;
  }
  new api(title, { body });
}

async function granted(ask: boolean) {
  if (Platform.OS === 'web') {
    const api = webNotification();
    if (!api) {
      return false;
    }
    if (api.permission === 'granted') {
      return true;
    }
    if (!ask || api.permission === 'denied') {
      return false;
    }
    const status = await api.requestPermission();
    return status === 'granted';
  }

  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') {
    return true;
  }
  if (!ask || !current.canAskAgain) {
    return false;
  }
  const next = await Notifications.requestPermissionsAsync();
  return next.status === 'granted';
}

async function presentNow(id: string, title: string, body: string) {
  if (Platform.OS === 'web') {
    showWeb(title, body);
    return;
  }
  await Notifications.scheduleNotificationAsync({
    identifier: `${id}-now`,
    content: { title, body, sound: 'default' },
    trigger: null,
  });
}

async function presentLater(id: string, title: string, body: string, at: number, link?: NoticeLink) {
  if (at <= Date.now() + 15000) {
    return;
  }
  if (Platform.OS === 'web') {
    const existing = webTimers.get(id);
    if (existing) {
      clearTimeout(existing);
    }
    webTimers.set(
      id,
      setTimeout(() => {
        webTimers.delete(id);
        showWeb(title, body);
      }, at - Date.now()),
    );
    return;
  }
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: 'default', data: link ? { link } : {} },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(at),
      channelId,
    },
  });
}

export async function prepareNotifications() {
  if (Platform.OS === 'web') {
    return;
  }
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  await ensureChannel();
  if (kv.get(askedKey)) {
    return;
  }
  kv.set(askedKey, '1');
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted' || !current.canAskAgain) {
    return;
  }
  await Notifications.requestPermissionsAsync();
}

export async function scheduleReminder(input: ReminderInput) {
  const allowed = await granted(input.ask);
  if (!allowed) {
    return false;
  }
  await cancelReminder(input.id);
  if (input.confirm) {
    await presentNow(input.id, input.title, input.body);
  }
  if (input.at) {
    await presentLater(input.id, input.laterTitle, input.laterBody, input.at, input.link);
  }
  return true;
}

export async function cancelReminder(id: string) {
  const timer = webTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    webTimers.delete(id);
  }
  if (Platform.OS === 'web') {
    return;
  }
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
}
