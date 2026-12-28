import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  AccessToken,
  IngressAudioEncodingPreset,
  IngressAudioOptions,
  IngressClient,
  IngressInput,
  IngressVideoEncodingPreset,
  IngressVideoOptions,
  TrackSource,
} from 'npm:livekit-server-sdk@2.13.3';

const room = 'mezat-042';
const obsName = 'turkopal-obs';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers });
}

async function shortHash(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest).slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// OBS için tek ve kalıcı bir giriş noktası tutulur. "reset" eski anahtarı geçersiz kılıp yenisini üretir.
async function obsEntry(url: string, apiKey: string, apiSecret: string, reset: boolean) {
  const client = new IngressClient(url.replace(/^wss:/, 'https:'), apiKey, apiSecret);
  const found = (await client.listIngress({ roomName: room })).filter((item) => item.name === obsName);
  if (reset) {
    for (const item of found) {
      await client.deleteIngress(item.ingressId);
    }
  }
  const entry =
    (reset ? undefined : found[0]) ??
    (await client.createIngress(IngressInput.RTMP_INPUT, {
      name: obsName,
      roomName: room,
      participantIdentity: 'obs-yayin',
      participantName: 'Sunucu',
      enableTranscoding: true,
      video: new IngressVideoOptions({
        source: TrackSource.CAMERA,
        encodingOptions: { case: 'preset', value: IngressVideoEncodingPreset.H264_720P_30FPS_3_LAYERS },
      }),
      audio: new IngressAudioOptions({
        source: TrackSource.MICROPHONE,
        encodingOptions: { case: 'preset', value: IngressAudioEncodingPreset.OPUS_STEREO_96KBPS },
      }),
    }));
  return { server: entry.url, key: entry.streamKey };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }

  const clean = (value: string | undefined) => (value ?? '').trim().replace(/^['"]|['"]$/g, '');
  const url = clean(Deno.env.get('LIVEKIT_URL'));
  const apiKey = clean(Deno.env.get('LIVEKIT_API_KEY'));
  const apiSecret = clean(Deno.env.get('LIVEKIT_API_SECRET'));
  if (!url.startsWith('wss://') || !apiKey || !apiSecret) {
    return json({ error: 'LiveKit anahtarları tanımlı değil.' });
  }

  let publish = false;
  let obs: 'get' | 'reset' | null = null;
  try {
    const body = (await req.json()) as { publish?: unknown; obs?: unknown };
    publish = body.publish === true;
    obs = body.obs === 'get' || body.obs === 'reset' ? body.obs : null;
  } catch {
    publish = false;
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (publish || obs) {
    if (!user) {
      return json({ error: 'Yayın açmak için giriş yap.' });
    }
    const { data: profile } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
    const allowed = profile?.is_admin === true;
    if (!allowed) {
      return json({ error: 'Yayını yalnız yönetici açabilir.' });
    }
  }

  if (obs) {
    try {
      return json(await obsEntry(url, apiKey, apiSecret, obs === 'reset'));
    } catch (error) {
      console.error('obs', error instanceof Error ? error.message : error);
      return json({ error: 'OBS bağlantısı hazırlanamadı. Biraz sonra tekrar dene.' });
    }
  }

  // Kimlik yayındaki herkese görünür, bu yüzden üye numarası yazılmaz.
  // Yayıncınınki sabittir: yeniden bağlanınca eski bağlantısının yerine geçer.
  const identity = publish && user ? `yayin-${await shortHash(user.id)}` : `izleyici-${crypto.randomUUID()}`;
  const token = new AccessToken(apiKey, apiSecret, {
    identity,
    name: publish ? 'Sunucu' : 'İzleyici',
    ttl: '2h',
  });
  token.addGrant({
    roomJoin: true,
    room,
    canPublish: publish,
    canSubscribe: true,
    canPublishData: false,
  });

  const jwt = await token.toJwt();
  if (jwt.split('.').length !== 3) {
    return json({ error: 'Yayın jetonu oluşturulamadı.' });
  }
  return json({ url, token: jwt });
});
