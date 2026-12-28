import { RemoteTrackPublication, Track } from 'livekit-client';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LiveStageFrame, type LiveStageProps } from '@/components/LiveStageFrame';
import { engineMissing, liveKit, startEngineAudio, stopEngineAudio } from '@/lib/liveEngine';
import { fetchLiveToken } from '@/lib/liveKit';

type Kit = NonNullable<typeof liveKit>;

// Yayını izleyen ekran. Görüntü telefondan da OBS'ten de gelse aynıdır.
export function LiveStage({ silent = false, onViewers, onPicture }: LiveStageProps) {
  const viewersRef = useRef(onViewers);
  const pictureRef = useRef(onPicture);
  const [creds, setCreds] = useState<{ url: string; token: string } | null>(null);
  const [status, setStatus] = useState(engineMissing ?? 'Yayına bağlanıyor');
  const [picture, setPicture] = useState(false);

  useEffect(() => {
    viewersRef.current = onViewers;
    pictureRef.current = onPicture;
  });

  useEffect(() => {
    if (!liveKit) {
      return;
    }
    let cancelled = false;
    void startEngineAudio();
    void fetchLiveToken(false).then((result) => {
      if (cancelled) {
        return;
      }
      if ('error' in result) {
        setStatus(result.error);
        return;
      }
      setCreds(result);
      setStatus('');
    });
    return () => {
      cancelled = true;
      viewersRef.current?.(0);
      pictureRef.current?.(false);
      void stopEngineAudio();
    };
  }, []);

  if (!liveKit || !creds) {
    return <LiveStageFrame status={status} />;
  }

  return (
    <LiveStageFrame status={status || (picture ? '' : 'Görüntü bekleniyor')}>
      <View style={styles.fill}>
        <liveKit.LiveKitRoom
          serverUrl={creds.url}
          token={creds.token}
          connect
          audio={false}
          video={false}
          options={{ adaptiveStream: { pixelDensity: 'screen' } }}
          onError={() => setStatus('Yayına bağlanılamadı. İnternetini kontrol et.')}>
          <Picture
            kit={liveKit}
            silent={silent}
            onPicture={(shown) => {
              setPicture(shown);
              pictureRef.current?.(shown);
            }}
          />
          <ViewerCount kit={liveKit} onViewers={(count) => viewersRef.current?.(count)} />
        </liveKit.LiveKitRoom>
      </View>
    </LiveStageFrame>
  );
}

function ViewerCount({ kit, onViewers }: { kit: Kit; onViewers: (count: number) => void }) {
  const count = kit.useParticipants().filter((person) => person.identity.startsWith('izleyici-')).length;
  const reportRef = useRef(onViewers);

  useEffect(() => {
    reportRef.current = onViewers;
  });

  useEffect(() => {
    reportRef.current(count);
  }, [count]);

  return null;
}

function Picture({ kit, silent, onPicture }: { kit: Kit; silent: boolean; onPicture: (shown: boolean) => void }) {
  const tracks = kit.useTracks([Track.Source.Camera]);
  const sounds = kit.useTracks([Track.Source.Microphone], { onlySubscribed: false });
  const reportRef = useRef(onPicture);
  const shown = tracks.find((item) => kit.isTrackReference(item) && !item.participant.isLocal);
  const visible = shown !== undefined;

  useEffect(() => {
    reportRef.current = onPicture;
  });

  useEffect(() => {
    reportRef.current(visible);
  }, [visible]);

  useEffect(() => {
    for (const item of sounds) {
      if (item.publication instanceof RemoteTrackPublication) {
        item.publication.setSubscribed(!silent);
      }
    }
  }, [silent, sounds]);

  return (
    <View style={styles.fill}>
      {shown && kit.isTrackReference(shown) ? (
        <kit.VideoTrack trackRef={shown} style={styles.fill} objectFit="cover" zOrder={0} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
