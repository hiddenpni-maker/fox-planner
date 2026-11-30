import { Platform } from 'react-native';
import { createAudioPlayer, preload, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type BreathingPhase = 'inhale' | 'holdFull' | 'exhale' | 'holdEmpty';

type NativeBreathKey = 'inhale' | 'exhale';

const NATIVE_BREATH_ASSETS: Record<NativeBreathKey, number> = {
  inhale: require('../../assets/sounds/breath_inhale.wav'),
  exhale: require('../../assets/sounds/breath_exhale.wav'),
};

const nativeBreathPlayers: Partial<Record<NativeBreathKey, AudioPlayer>> = {};
let activeNativeBreath: NativeBreathKey | null = null;
let nativeBreathModeReady = false;

if (Platform.OS !== 'web') {
  try {
    void preload(NATIVE_BREATH_ASSETS.inhale);
    void preload(NATIVE_BREATH_ASSETS.exhale);
  } catch {
    // Ignore preloading errors in headless runtimes.
  }
}

async function ensureNativeBreathMode(): Promise<void> {
  if (nativeBreathModeReady || Platform.OS === 'web') return;
  nativeBreathModeReady = true;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    // Ignore unsupported audio mode options.
  }
}

let activeCtx: AudioContext | null = null;

/** Generates velvety pink-filtered noise that closely mimics soft human nasal/mouth airflow. */
function createVelvetBreathBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  for (let i = 0; i < len; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    b3 = 0.88 * b3 + white * 0.06;
    data[i] = (b0 + b1 + b2 + b3) * 0.42;
  }
  return buffer;
}

export function stopBreathingAudio(): void {
  if (activeNativeBreath) {
    try {
      nativeBreathPlayers[activeNativeBreath]?.pause();
    } catch {
      // Ignore pause errors.
    }
    activeNativeBreath = null;
  }

  if (!activeCtx) return;
  try {
    void activeCtx.close();
  } catch {
    // Ignore already-closed context.
  }
  activeCtx = null;
}

async function playNativeBreathPhase(phase: NativeBreathKey): Promise<void> {
  try {
    await ensureNativeBreathMode();
    let player = nativeBreathPlayers[phase];
    if (!player) {
      player = createAudioPlayer(NATIVE_BREATH_ASSETS[phase]);
      player.volume = 0.82;
      nativeBreathPlayers[phase] = player;
    } else {
      await player.seekTo(0).catch(() => {});
    }
    activeNativeBreath = phase;
    player.play();
  } catch {
    // Ignore native playback errors gracefully.
  }
}

/**
 * Natural, soft breath-only audio cues for 4-4-4-4 Box Breathing (Web + Android/iOS):
 * - Inhale: gentle rising soft air-intake breath (4s)
 * - Exhale: warm, lower-pitched soothing exhale sigh (4s)
 * - Hold / Rest phases: complete peaceful silence
 */
export function playBreathingPhaseCue(phase: BreathingPhase, durationSec = 4.0): void {
  stopBreathingAudio();

  // Complete peaceful silence during both hold/rest phases
  if (phase === 'holdFull' || phase === 'holdEmpty') {
    return;
  }

  if (Platform.OS !== 'web') {
    void playNativeBreathPhase(phase);
    return;
  }

  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioCtx = g.AudioContext ?? g.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    activeCtx = ctx;
    const now = ctx.currentTime;
    const dur = Math.max(1.8, durationSec - 0.15);

    const source = ctx.createBufferSource();
    source.buffer = createVelvetBreathBuffer(ctx, dur + 0.15);

    // Sculpt realistic soft airflow formants (no harsh electronic synths)
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.95;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';

    const gain = ctx.createGain();

    if (phase === 'inhale') {
      // Soft rising nasal inhale: gradually opens from warm 360Hz to airy 920Hz
      band.frequency.setValueAtTime(360, now);
      band.frequency.exponentialRampToValueAtTime(920, now + dur * 0.85);
      lowpass.frequency.setValueAtTime(1100, now);
      lowpass.frequency.exponentialRampToValueAtTime(1850, now + dur * 0.85);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + dur * 0.35);
      gain.gain.linearRampToValueAtTime(0.24, now + dur * 0.78);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else {
      // Warm soothing exhale sigh: starts soft & open then gently settles downward
      band.frequency.setValueAtTime(760, now);
      band.frequency.exponentialRampToValueAtTime(240, now + dur);
      lowpass.frequency.setValueAtTime(1450, now);
      lowpass.frequency.exponentialRampToValueAtTime(520, now + dur);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.35);
      gain.gain.linearRampToValueAtTime(0.14, now + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    }

    source.connect(band);
    band.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(ctx.destination);

    source.start(now);
    source.stop(now + dur + 0.06);
  } catch {
    // Ignore autoplay restrictions gracefully.
  }
}
