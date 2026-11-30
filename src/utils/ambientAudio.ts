import { Platform } from 'react-native';
import { createAudioPlayer, preload, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type AmbientSoundId = 'none' | 'rain' | 'brown' | 'wind';

export interface AmbientSoundOption {
  id: AmbientSoundId;
  icon: string;
  labelFa: string;
  labelEn: string;
}

export const AMBIENT_SOUND_OPTIONS: AmbientSoundOption[] = [
  { id: 'none', icon: 'volume-mute-outline', labelFa: 'خاموش', labelEn: 'Off' },
  { id: 'rain', icon: 'rainy-outline', labelFa: 'باران آرام', labelEn: 'Soft Rain' },
  { id: 'brown', icon: 'radio-outline', labelFa: 'نویز قهوه‌ای', labelEn: 'Brown Noise' },
  { id: 'wind', icon: 'leaf-outline', labelFa: 'نسیم جنگل', labelEn: 'Forest Breeze' },
];

type NativeAmbientKey = Exclude<AmbientSoundId, 'none'>;

const NATIVE_AMBIENT_ASSETS: Record<NativeAmbientKey, number> = {
  rain: require('../../assets/sounds/ambient_rain.wav'),
  brown: require('../../assets/sounds/ambient_brown.wav'),
  wind: require('../../assets/sounds/ambient_wind.wav'),
};

const nativePlayers: Partial<Record<NativeAmbientKey, AudioPlayer>> = {};
let activeNativeKey: NativeAmbientKey | null = null;
let nativeAudioModeReady = false;

if (Platform.OS !== 'web') {
  try {
    (Object.keys(NATIVE_AMBIENT_ASSETS) as NativeAmbientKey[]).forEach((k) => {
      void preload(NATIVE_AMBIENT_ASSETS[k]);
    });
  } catch {
    // Ignore preloading errors in headless runtimes.
  }
}

async function ensureNativeAmbientMode(): Promise<void> {
  if (nativeAudioModeReady || Platform.OS === 'web') return;
  nativeAudioModeReady = true;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    // Fallback gracefully if device restricts background mode.
  }
}

type WebAudioNodes = {
  ctx: AudioContext;
  source: AudioBufferSourceNode;
  gain: GainNode;
};

let activeNodes: WebAudioNodes | null = null;

function createNoiseBuffer(ctx: AudioContext, mode: NativeAmbientKey): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (mode === 'brown') {
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.8;
    }
  } else if (mode === 'rain') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.04) * 0.45;
    }
  } else {
    let prev = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      prev = prev * 0.96 + white * 0.04;
      const swell = 0.65 + 0.35 * Math.sin((i / length) * Math.PI * 2);
      data[i] = prev * swell * 1.4;
    }
  }
  return buffer;
}

export function stopAmbientSound(): void {
  if (activeNativeKey) {
    try {
      nativePlayers[activeNativeKey]?.pause();
    } catch {
      // Ignore native pause cleanup errors.
    }
    activeNativeKey = null;
  }

  if (!activeNodes) return;
  try {
    activeNodes.source.stop();
    activeNodes.source.disconnect();
    activeNodes.gain.disconnect();
    void activeNodes.ctx.close();
  } catch {
    // Ignore cleanup errors when audio context is already closed.
  }
  activeNodes = null;
}

async function startNativeAmbient(mode: NativeAmbientKey, volume: number): Promise<void> {
  try {
    await ensureNativeAmbientMode();
    let player = nativePlayers[mode];
    if (!player) {
      player = createAudioPlayer(NATIVE_AMBIENT_ASSETS[mode]);
      player.loop = true;
      nativePlayers[mode] = player;
    } else {
      await player.seekTo(0).catch(() => {});
    }
    player.loop = true;
    player.volume = Math.max(0.15, Math.min(0.95, volume * 2.2));
    activeNativeKey = mode;
    player.play();
  } catch {
    // Ignore native playback errors gracefully.
  }
}

export function startAmbientSound(mode: AmbientSoundId, volume = 0.28): boolean {
  stopAmbientSound();
  if (mode === 'none') return false;

  if (Platform.OS !== 'web') {
    void startNativeAmbient(mode, volume);
    return true;
  }

  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioCtx = g.AudioContext ?? g.webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    const buffer = createNoiseBuffer(ctx, mode);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mode === 'rain' ? 1400 : mode === 'brown' ? 420 : 780;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.02, Math.min(0.6, volume));

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    activeNodes = { ctx, source, gain };
    return true;
  } catch {
    return false;
  }
}
