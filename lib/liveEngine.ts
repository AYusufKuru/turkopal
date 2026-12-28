type Kit = typeof import('@livekit/react-native');

function loadKit(): Kit | null {
  try {
    // Expo Go'da yerel modül yoktur, bu yüzden denenerek yüklenir.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const kit = require('@livekit/react-native') as Kit;
    kit.registerGlobals();
    return kit;
  } catch {
    return null;
  }
}

export const liveKit = loadKit();
export const engineMissing = liveKit ? null : 'Canlı yayın bu sürümde açılamıyor. Uygulamayı güncelle.';

export async function startEngineAudio() {
  await liveKit?.AudioSession.startAudioSession();
}

export async function stopEngineAudio() {
  await liveKit?.AudioSession.stopAudioSession();
}
