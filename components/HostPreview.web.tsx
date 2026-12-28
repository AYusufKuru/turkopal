import type { LocalVideoTrack } from 'livekit-client';
import { useEffect, useRef } from 'react';

// Yayına çıkmadan önce de, yayındayken de yöneticinin kendi kamerası.
export function HostPreview({ track, mirror }: { track: LocalVideoTrack; mirror: boolean }) {
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const element = video.current;
    if (!element) {
      return;
    }
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);

  return (
    <video
      ref={video}
      autoPlay
      playsInline
      muted
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        transform: mirror ? 'scaleX(-1)' : undefined,
      }}
    />
  );
}
