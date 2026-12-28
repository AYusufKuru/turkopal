import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { kv } from '@/lib/kv';
import { ensureChannel } from '@/lib/notify';
import { supabase } from '@/lib/supabase';

const tokenKey = 'turkopal.push.token';

// İzin verilmişse cihazı sunucuya kaydeder. İzin burada istenmez.
export async function registerPush() {
  if (Platform.OS === 'web' || !supabase) {
    return;
  }
  try {
    await ensureChannel();
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') {
      return;
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (!error) {
      kv.set(tokenKey, token);
    }
  } catch {
    // Bildirim altyapısı kurulmamış derlemede uygulama bildirimsiz çalışmaya devam eder.
  }
}

export async function removePush() {
  const token = kv.get(tokenKey);
  if (!token || !supabase) {
    return;
  }
  kv.remove(tokenKey);
  await supabase.rpc('remove_push_token', { p_token: token });
}
