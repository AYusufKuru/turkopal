import { supabase } from '@/lib/supabase';

export type LiveKitCreds = {
  url: string;
  token: string;
};

export type ObsCreds = { server: string; key: string };

const unreachable = 'Yayın sunucusuna ulaşılamadı. İnternetini kontrol edip tekrar dene.';

async function callLive(body: Record<string, unknown>): Promise<Record<string, unknown> | { error: string }> {
  if (!supabase) {
    return { error: 'Kamera yayını için Supabase bağlantısı gerekli.' };
  }
  const { data, error } = await supabase.functions.invoke('live-token', { body });
  return error || !data || typeof data !== 'object' ? { error: unreachable } : (data as Record<string, unknown>);
}

export async function fetchLiveToken(publish: boolean): Promise<LiveKitCreds | { error: string }> {
  const body = await callLive({ publish });
  if (typeof body.error === 'string' && body.error) {
    return { error: body.error };
  }
  if (!('url' in body) || typeof body.url !== 'string' || typeof body.token !== 'string' || !body.url || !body.token) {
    return { error: 'Yayın jetonu alınamadı.' };
  }
  return { url: body.url, token: body.token };
}

// OBS'in "Yayın" ayarına yazılacak sunucu adresi ve anahtar. Yalnız yöneticiye verilir.
export async function fetchObs(reset: boolean): Promise<ObsCreds | { error: string }> {
  const body = await callLive({ obs: reset ? 'reset' : 'get' });
  if (typeof body.error === 'string' && body.error) {
    return { error: body.error };
  }
  if (!('server' in body) || typeof body.server !== 'string' || typeof body.key !== 'string' || !body.server || !body.key) {
    return { error: 'OBS bilgileri alınamadı. Tekrar dene.' };
  }
  return { server: body.server, key: body.key };
}
