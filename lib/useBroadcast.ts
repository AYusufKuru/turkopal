import { createLocalTracks, LocalVideoTrack, Room, RoomEvent, type LocalTrack } from 'livekit-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { engineMissing, startEngineAudio, stopEngineAudio } from '@/lib/liveEngine';
import { fetchLiveToken } from '@/lib/liveKit';

export type Facing = 'environment' | 'user';

// kapali: kamera kapalı, hazir: önizleme var ama kimse görmüyor, yayinda: izleyiciler görüyor
type Phase = 'kapali' | 'aciliyor' | 'hazir' | 'baglaniyor' | 'yayinda' | 'koptu';

function reasonOf(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  const text = error instanceof Error ? error.message : '';
  if (name === 'NotAllowedError' || /permission|denied/i.test(text)) {
    return 'Kamera ve mikrofon izni verilmedi. Telefonun ayarlarından TURKOPAL için izin ver.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Kamera veya mikrofon bulunamadı.';
  }
  return 'Kamera açılamadı. Kamerayı kullanan başka uygulama varsa kapatıp tekrar dene.';
}

// Telefon kamerasıyla yayın: önce yalnız önizleme açılır, odaya ancak "Yayını başlat" deyince bağlanılır.
export function useBroadcast() {
  const [phase, setPhase] = useState<Phase>('kapali');
  const [problem, setProblem] = useState<string | null>(null);
  const [camera, setCamera] = useState<LocalVideoTrack | null>(null);
  const [facing, setFacing] = useState<Facing>('environment');
  const [viewers, setViewers] = useState(0);
  const [flipping, setFlipping] = useState(false);
  const tracks = useRef<LocalTrack[]>([]);
  const room = useRef<Room | null>(null);
  // Her açma ve kapamada artar, geç gelen sonuç eski ekranı değiştirmesin diye.
  const turn = useRef(0);
  const turning = useRef(false);

  const close = useCallback(() => {
    turn.current += 1;
    const current = room.current;
    room.current = null;
    void current?.disconnect();
    tracks.current.forEach((track) => track.stop());
    if (tracks.current.length > 0) {
      void stopEngineAudio();
    }
    tracks.current = [];
    setCamera(null);
    setViewers(0);
    setPhase('kapali');
  }, []);

  useEffect(() => close, [close]);

  const open = useCallback(async () => {
    if (engineMissing) {
      setProblem(engineMissing);
      return false;
    }
    if (tracks.current.length > 0) {
      return true;
    }
    turn.current += 1;
    const mine = turn.current;
    setProblem(null);
    setPhase('aciliyor');
    try {
      await startEngineAudio();
      const next = await createLocalTracks({ audio: true, video: { facingMode: 'environment' } });
      if (turn.current !== mine) {
        next.forEach((track) => track.stop());
        return false;
      }
      tracks.current = next;
      setFacing('environment');
      setCamera(next.find((track): track is LocalVideoTrack => track instanceof LocalVideoTrack) ?? null);
      setPhase('hazir');
      return true;
    } catch (error) {
      void stopEngineAudio();
      if (turn.current === mine) {
        setProblem(reasonOf(error));
        setPhase('kapali');
      }
      return false;
    }
  }, []);

  // Odaya bağlanıp görüntüyü gönderir. Hata olursa mesajı döner, önizleme açık kalır.
  const connect = useCallback(async (): Promise<string | null> => {
    const mine = turn.current;
    setPhase('baglaniyor');
    const fail = (message: string) => {
      if (turn.current === mine) {
        setPhase('hazir');
      }
      return message;
    };
    const token = await fetchLiveToken(true);
    if ('error' in token) {
      return fail(token.error);
    }
    if (turn.current !== mine) {
      return 'Yayın kapatıldı.';
    }
    // Bağlantı kapansa da kamera açık kalsın, önizleme ekranı kararmasın.
    const next = new Room({ stopLocalTrackOnUnpublish: false });
    const count = () => setViewers([...next.remoteParticipants.values()].filter((one) => one.identity.startsWith('izleyici-')).length);
    next.on(RoomEvent.ParticipantConnected, count);
    next.on(RoomEvent.ParticipantDisconnected, count);
    next.on(RoomEvent.Disconnected, () => {
      if (room.current === next) {
        room.current = null;
        setViewers(0);
        setPhase('koptu');
      }
    });
    try {
      await next.connect(token.url, token.token, { autoSubscribe: false });
      for (const track of tracks.current) {
        await next.localParticipant.publishTrack(track);
      }
    } catch {
      void next.disconnect(false);
      return fail('Yayın sunucusuna bağlanılamadı. İnternetini kontrol edip tekrar dene.');
    }
    if (turn.current !== mine) {
      void next.disconnect();
      return 'Yayın kapatıldı.';
    }
    room.current = next;
    count();
    setPhase('yayinda');
    return null;
  }, []);

  // Yayın açılamadığında odadan çıkar ama önizlemeyi kapatmaz.
  const leave = useCallback(() => {
    const current = room.current;
    room.current = null;
    void current?.disconnect(false);
    setViewers(0);
    setPhase('hazir');
  }, []);

  // Yayındaki görüntüyü yalnız kamerayı yeniden açmak değiştirir, açık kameraya yön vermek işe yaramaz.
  const turnCamera = useCallback(async (next: Facing) => {
    const video = tracks.current.find((track): track is LocalVideoTrack => track instanceof LocalVideoTrack);
    if (!video || turning.current) {
      return false;
    }
    turning.current = true;
    setFlipping(true);
    try {
      await video.restartTrack({ facingMode: next });
      setFacing(next);
      return true;
    } catch {
      return false;
    } finally {
      turning.current = false;
      setFlipping(false);
    }
  }, []);

  const flip = useCallback(async () => {
    const next = facing === 'environment' ? 'user' : 'environment';
    if (await turnCamera(next)) {
      return true;
    }
    // Öteki kamera açılamadıysa eskisine dönülür, ekran siyah kalmaz.
    await turnCamera(facing);
    return false;
  }, [facing, turnCamera]);

  // Telefon arka plandayken sistem kamerayı durdurabilir, dönünce yeniden açılır.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active' && camera?.mediaStreamTrack.readyState === 'ended') {
        void turnCamera(facing);
      }
    });
    return () => listener.remove();
  }, [camera, facing, turnCamera]);

  return { phase, problem, camera, facing, viewers, flipping, open, close, connect, leave, flip };
}
