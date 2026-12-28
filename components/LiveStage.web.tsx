import { Room, RoomEvent, Track } from 'livekit-client';
import { useEffect, useRef, useState } from 'react';

import { LiveStageFrame, type LiveStageProps } from '@/components/LiveStageFrame';
import { fetchLiveToken } from '@/lib/liveKit';

// Yayını izleyen ekran. Görüntü telefondan da OBS'ten de gelse aynıdır.
export function LiveStage({ silent = false, onViewers, onPicture }: LiveStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewersRef = useRef(onViewers);
  const pictureRef = useRef(onPicture);
  const roomRef = useRef<Room | null>(null);
  const [status, setStatus] = useState('Yayına bağlanıyor');
  const [picture, setPicture] = useState(false);
  const [needsSound, setNeedsSound] = useState(false);

  useEffect(() => {
    viewersRef.current = onViewers;
    pictureRef.current = onPicture;
  });

  useEffect(() => {
    let cancelled = false;
    const room = new Room();
    roomRef.current = room;

    const showPicture = (shown: boolean) => {
      if (!cancelled) {
        setPicture(shown);
        pictureRef.current?.(shown);
      }
    };
    const reportCount = () => {
      if (!cancelled) {
        const others = [...room.remoteParticipants.values()].filter((person) => person.identity.startsWith('izleyici-'));
        viewersRef.current?.(others.length + 1);
      }
    };
    room.on(RoomEvent.ParticipantConnected, reportCount);
    room.on(RoomEvent.ParticipantDisconnected, reportCount);
    room.on(RoomEvent.Disconnected, () => {
      if (!cancelled) {
        viewersRef.current?.(0);
        showPicture(false);
        setStatus('Bağlantı koptu. Sayfayı yenile.');
      }
    });
    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Audio) {
        // Ses kendi gizli öğesinde çalar.
        if (!silent) {
          track.attach();
        }
        return;
      }
      if (videoRef.current && track.kind === Track.Kind.Video) {
        track.attach(videoRef.current);
        showPicture(true);
      }
    });
    room.on(RoomEvent.TrackUnsubscribed, (track) => {
      track.detach().forEach((element) => track.kind === Track.Kind.Audio && element.remove());
      if (track.kind === Track.Kind.Video) {
        showPicture(false);
      }
    });

    void (async () => {
      const result = await fetchLiveToken(false);
      if (cancelled) {
        return;
      }
      if ('error' in result) {
        setStatus(result.error);
        return;
      }
      try {
        await room.connect(result.url, result.token);
        if (cancelled) {
          void room.disconnect();
          return;
        }
        if (!silent) {
          await room.startAudio().catch(() => undefined);
        }
        if (!cancelled) {
          setNeedsSound(!silent && !room.canPlaybackAudio);
          reportCount();
          setStatus('');
        }
      } catch {
        if (!cancelled) {
          setStatus('Yayına bağlanılamadı. İnternetini kontrol et.');
        }
      }
    })();

    return () => {
      cancelled = true;
      viewersRef.current?.(0);
      pictureRef.current?.(false);
      void room.disconnect();
      roomRef.current = null;
    };
  }, [silent]);

  // Tarayıcı sesi ancak dokunuştan sonra açar; sayfanın neresine dokunulduğu fark etmez.
  useEffect(() => {
    if (!needsSound) {
      return;
    }
    const startSound = () => {
      roomRef.current
        ?.startAudio()
        .then(() => setNeedsSound(false))
        .catch(() => undefined);
    };
    document.addEventListener('click', startSound);
    return () => document.removeEventListener('click', startSound);
  }, [needsSound]);

  return (
    <LiveStageFrame status={status || (picture ? (needsSound ? 'Ses için ekrana dokun.' : '') : 'Görüntü bekleniyor')}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={silent}
        style={{ width: '100%', height: '100%', objectFit: 'cover', backgroundColor: '#14080C' }}
      />
    </LiveStageFrame>
  );
}
