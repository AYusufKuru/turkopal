import { supabase } from '@/lib/supabase';

type Failure = { code?: string; message?: string };

function explain(error: Failure) {
  const message = error.message ?? '';
  if (message.includes('yetkisiz') || error.code === '42501') {
    return 'Bu hesap sunucuda yönetici değil.';
  }
  // P0001: kuralı sunucu kendi cümlesiyle açıklar.
  if (error.code === 'P0001' && message) {
    return message;
  }
  return 'Sunucuya kaydedilemedi. İnternetini kontrol edip tekrar dene.';
}

export async function adminCall<T = unknown>(name: string, args?: Record<string, unknown>) {
  if (!supabase) {
    return { data: null, message: 'Sunucu bağlantısı yok.' };
  }
  const { data, error } = await supabase.rpc(name, args);
  return error ? { data: null, message: explain(error) } : { data: data as T, message: null };
}
