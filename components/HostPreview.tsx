import { TrackEvent, type LocalVideoTrack } from 'livekit-client';
import { useEffect, useState, type ComponentType } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';

import { liveKit } from '@/lib/liveEngine';

type ViewProps = { streamURL: string; style: ViewStyle; objectFit: 'cover'; mirror: boolean; zOrder: number };

function loadView(): ComponentType<ViewProps> | null {
  if (!liveKit) {
    return null;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('@livekit/react-native-webrtc') as { RTCView: ComponentType<ViewProps> }).RTCView;
}

const CameraView = loadView();

function streamUrl(track: LocalVideoTrack) {
  return (track.mediaStream as unknown as { toURL: () => string } | undefined)?.toURL() ?? '';
}

// Yayına çıkmadan önce de, yayındayken de yöneticinin kendi kamerası.
export function HostPreview({ track, mirror }: { track: LocalVideoTrack; mirror: boolean }) {
  const [url, setUrl] = useState(() => streamUrl(track));

  useEffect(() => {
    const refresh = () => setUrl(streamUrl(track));
    refresh();
    // Kamera çevrilince görüntünün kaynağı değişir.
    track.on(TrackEvent.Restarted, refresh);
    return () => {
      track.off(TrackEvent.Restarted, refresh);
    };
  }, [track]);

  return CameraView && url ? (
    <CameraView streamURL={url} style={styles.fill} objectFit="cover" mirror={mirror} zOrder={0} />
  ) : null;
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
