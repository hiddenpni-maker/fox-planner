import { Platform } from 'react-native';
import { createAudioPlayer, preload, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type BreathingPhase = 'inhale' | 'holdFull' | 'exhale' | 'holdEmpty';

type NativeBreathKey = 'inhale' | 'exhale' | 'hold';

const NATIVE_BREATH_ASSETS: Record<NativeBreathKey, number> = {
  inhale: require('../../assets/sounds/breath_inhale.wav'),
  exhale: require('../../assets/sounds/breath_exhale.wav'),
  hold: require('../../assets/sounds/breath_hold.wav'),
};

const nativeBreathPlayers: Partial<Record<NativeBreathKey, AudioPlayer>> = {};
let activeNativeBreath: NativeBreathKey | null = null;
let nativeBreathModeReady = false;

if (Platform.OS !== 'web') {
  try {
    void preload(NATIVE_BREATH_ASSETS.inhale);
    void preload(NATIVE_BREATH_ASSETS.exhale);
    void preload(NATIVE_BREATH_ASSETS.hold);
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

/** Generates velvety pink-filtered noise for the soft airy breath layer on Web. */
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
    data[i] = (b0 + b1 + b2 + b3) * 0.35;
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
      player.volume = phase === 'hold' ? 0.55 : 0.85;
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
 * Lush, meditative breathing audio cues inspired by One UI / Calm:
 * - Inhale: warm rising ambient harmonic pad layered with soft silky airflow
 * - Exhale: warm descending soothing pad with gentle releasing breeze
 * - Hold: optional ultra-soft Tibetan harmonic chime (silent when holdChimeEnabled = false)
 */
export function playBreathingPhaseCue(
  phase: BreathingPhase,
  durationSec = 4.0,
  holdChimeEnabled = true
): void {
  stopBreathingAudio();

  const isHold = phase === 'holdFull' || phase === 'holdEmpty';
  if (isHold && !holdChimeEnabled) {
    return;
  }

  if (Platform.OS !== 'web') {
    const key: NativeBreathKey = isHold ? 'hold' : phase;
    void playNativeBreathPhase(key);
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

    if (isHold) {
      // Ultra-soft resonant harmonic chime pulse (C4 + G4 + C5)
      const freqs = [261.63, 392.0, 523.25];
      const amps = [0.09, 0.055, 0.028];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(amps[idx], now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.55);
      });
      return;
    }

    const dur = Math.max(1.8, durationSec - 0.12);

    // 1. Lush warm harmonic pad layer
    const chord =
      phase === 'inhale'
        ? [
            { start: 220.0, end: 261.63, gain: 0.085 },
            { start: 329.63, end: 392.0, gain: 0.065 },
            { start: 440.0, end: 587.33, gain: 0.038 },
            { start: 130.81, end: 146.83, gain: 0.055 },
          ]
        : [
            { start: 261.63, end: 220.0, gain: 0.085 },
            { start: 392.0, end: 329.63, gain: 0.065 },
            { start: 523.25, end: 392.0, gain: 0.038 },
            { start: 146.83, end: 130.81, gain: 0.055 },
          ];

    chord.forEach((note) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.start, now);
      osc.frequency.exponentialRampToValueAtTime(note.end, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(note.gain, now + dur * 0.35);
      gain.gain.linearRampToValueAtTime(note.gain * 0.85, now + dur * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.06);
    });

    // 2. Silky filtered breath airflow layer
    const source = ctx.createBufferSource();
    source.buffer = createVelvetBreathBuffer(ctx, dur + 0.15);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    if (phase === 'inhale') {
      lowpass.frequency.setValueAtTime(480, now);
      lowpass.frequency.exponentialRampToValueAtTime(1400, now + dur * 0.85);
    } else {
      lowpass.frequency.setValueAtTime(1150, now);
      lowpass.frequency.exponentialRampToValueAtTime(340, now + dur);
    }

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, now);
    airGain.gain.linearRampToValueAtTime(0.11, now + dur * 0.35);
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    source.connect(lowpass);
    lowpass.connect(airGain);
    airGain.connect(ctx.destination);
    source.start(now);
    source.stop(now + dur + 0.06);
  } catch {
    // Ignore autoplay restrictions gracefully.
  }
}
