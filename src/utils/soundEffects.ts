import { Platform } from 'react-native';
import { createAudioPlayer, preload, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import type { SoundStyleId } from '../types/planner';

export type SoundCueKind = 'task' | 'pomodoro' | 'mood' | 'reminder' | 'levelUp';

export interface SoundStyleMeta {
  id: SoundStyleId;
  icon: string;
  emoji: string;
  nameFa: string;
  nameEn: string;
  descFa: string;
  descEn: string;
}

export const SOUND_STYLES: SoundStyleMeta[] = [
  {
    id: 'crystal_kalimba',
    icon: 'sparkles-outline',
    emoji: '✨',
    nameFa: 'بلور و کالیمبا',
    nameEn: 'Crystal Kalimba',
    descFa: 'صدای فلزی-بلورین ظریف با گرمای کالیمبا',
    descEn: 'FM crystal bell attack with warm kalimba body',
  },
  {
    id: 'harp_breeze',
    icon: 'leaf-outline',
    emoji: '🌿',
    nameFa: 'چنگ بهاری آرام',
    nameEn: 'Harp Breeze',
    descFa: 'آرپژ روان چنگ روی گام پنتاتونیک',
    descEn: 'Flowing pentatonic plucked harp arpeggio',
  },
  {
    id: 'marimba_joy',
    icon: 'musical-notes-outline',
    emoji: '🎵',
    nameFa: 'ماریمبای چوبی',
    nameEn: 'Wooden Marimba',
    descFa: 'ضربه چوبی کوتاه، خشک و پرانرژی',
    descEn: 'Snappy percussive wooden marimba strike',
  },
  {
    id: 'fox_fanfare',
    icon: 'trophy-outline',
    emoji: '🦊',
    nameFa: 'آکورد پیانو Lo-Fi',
    nameEn: 'Lo-Fi Rhodes Chord',
    descFa: 'آکورد گرم پیانو الکتریک برای موفقیت‌ها',
    descEn: 'Warm detuned electric piano victory chord',
  },
  {
    id: 'zen_bell',
    icon: 'moon-outline',
    emoji: '🧘',
    nameFa: 'کاسه تبتی (ذن)',
    nameEn: 'Tibetan Zen Bowl',
    descFa: 'طنین عمیق و طولانی کاسه تبتی با لرزش آرام',
    descEn: 'Deep resonant Tibetan bowl with beating overtones',
  },
  {
    id: 'magic_sparkle',
    icon: 'game-controller-outline',
    emoji: '🌟',
    nameFa: 'لول‌آپ رترو (۸-بیت)',
    nameEn: 'Retro 8-Bit Level Up',
    descFa: 'صدای شاد و کلاسیک بازی‌های رترو برای XP',
    descEn: 'Playful chiptune square-wave level-up chime',
  },
  {
    id: 'cozy_pop',
    icon: 'water-outline',
    emoji: '🫧',
    nameFa: 'قطره آب مینیمال',
    nameEn: 'Minimal Water Drop',
    descFa: 'پاپ کوتاه و مدرن شبیه اپلیکیشن‌های iOS',
    descEn: 'Crisp upward pitch-bend water droplet pop',
  },
];

const SOUND_ASSETS: Record<SoundStyleId, number> = {
  crystal_kalimba: require('../../assets/sounds/crystal_kalimba.wav'),
  harp_breeze: require('../../assets/sounds/harp_breeze.wav'),
  marimba_joy: require('../../assets/sounds/marimba_joy.wav'),
  fox_fanfare: require('../../assets/sounds/fox_fanfare.wav'),
  zen_bell: require('../../assets/sounds/zen_bell.wav'),
  magic_sparkle: require('../../assets/sounds/magic_sparkle.wav'),
  cozy_pop: require('../../assets/sounds/cozy_pop.wav'),
};

const playerCache: Partial<Record<SoundStyleId, AudioPlayer>> = {};
let audioModeConfigured = false;

if (Platform.OS !== 'web') {
  try {
    (Object.keys(SOUND_ASSETS) as SoundStyleId[]).forEach((k) => {
      void preload(SOUND_ASSETS[k]);
    });
  } catch {
    // Ignore preloading errors in headless runtimes.
  }
}

async function ensureNativeAudioMode(): Promise<void> {
  if (audioModeConfigured || Platform.OS === 'web') return;
  audioModeConfigured = true;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    // Safe fallback if audio mode configuration is unsupported.
  }
}

async function playNativeWavStyle(styleId: SoundStyleId): Promise<void> {
  try {
    await ensureNativeAudioMode();
    let player = playerCache[styleId];
    if (!player) {
      player = createAudioPlayer(SOUND_ASSETS[styleId]);
      player.volume = 0.88;
      playerCache[styleId] = player;
    } else {
      await player.seekTo(0).catch(() => {});
    }
    player.play();
  } catch {
    // Ignore native playback errors gracefully.
  }
}

/** Triggers gentle haptic vibration on supported Android/iOS phones. */
export async function triggerHaptic(kind: 'light' | 'medium' | 'success' | 'warning'): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'success') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (kind === 'warning') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (kind === 'medium') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore when device lacks haptics.
  }
}

/**
 * Distinct acoustic-modeled Web Audio synthesizer so every sound style has its own
 * unmistakable instrument timbre (FM crystal, wooden marimba, Lo-Fi Rhodes, Tibetan bowl,
 * 8-bit chiptune, plucked harp, and iOS-style water droplet).
 */
function playWebRichPattern(styleId: SoundStyleId): void {
  try {
    const AudioCtx =
      (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
        .AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.85, now);
    master.connect(ctx.destination);

    if (styleId === 'cozy_pop') {
      // Modern iOS-style water droplet: fast upward pitch sweep + tiny second bubble
      [
        { t: 0, f0: 310, f1: 860, dur: 0.11, vol: 0.24 },
        { t: 0.085, f0: 520, f1: 1180, dur: 0.12, vol: 0.16 },
      ].forEach((b) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(b.f0, now + b.t);
        osc.frequency.exponentialRampToValueAtTime(b.f1, now + b.t + b.dur);
        g.gain.setValueAtTime(0.001, now + b.t);
        g.gain.linearRampToValueAtTime(b.vol, now + b.t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, now + b.t + b.dur);
        osc.connect(g);
        g.connect(master);
        osc.start(now + b.t);
        osc.stop(now + b.t + b.dur + 0.02);
      });
      return;
    }

    if (styleId === 'zen_bell') {
      // Deep Tibetan singing bowl: beating dual fundamentals + metallic shimmer
      const partials = [
        { f: 220, vol: 0.22, dur: 1.9 },
        { f: 223.2, vol: 0.14, dur: 1.85 },
        { f: 586.5, vol: 0.08, dur: 1.35 },
        { f: 1122, vol: 0.035, dur: 0.9 },
      ];
      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.f, now);
        g.gain.setValueAtTime(0.0008, now);
        g.gain.linearRampToValueAtTime(p.vol, now + 0.035);
        g.gain.exponentialRampToValueAtTime(0.0004, now + p.dur);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + p.dur + 0.05);
      });
      return;
    }

    if (styleId === 'marimba_joy') {
      // Percussive wooden marimba: snappy decay + 4th harmonic bar knock
      const hits = [
        { t: 0, f: 392.0 },
        { t: 0.08, f: 523.25 },
        { t: 0.16, f: 659.25 },
      ];
      hits.forEach((h) => {
        const start = now + h.t;
        const fund = ctx.createOscillator();
        const over = ctx.createOscillator();
        const fg = ctx.createGain();
        const og = ctx.createGain();
        fund.type = 'sine';
        over.type = 'triangle';
        fund.frequency.setValueAtTime(h.f * 1.03, start);
        fund.frequency.exponentialRampToValueAtTime(h.f, start + 0.018);
        over.frequency.setValueAtTime(h.f * 3.98, start);

        fg.gain.setValueAtTime(0.001, start);
        fg.gain.linearRampToValueAtTime(0.24, start + 0.006);
        fg.gain.exponentialRampToValueAtTime(0.0008, start + 0.19);

        og.gain.setValueAtTime(0.001, start);
        og.gain.linearRampToValueAtTime(0.11, start + 0.004);
        og.gain.exponentialRampToValueAtTime(0.0008, start + 0.055);

        fund.connect(fg);
        over.connect(og);
        fg.connect(master);
        og.connect(master);
        fund.start(start);
        over.start(start);
        fund.stop(start + 0.22);
        over.stop(start + 0.08);
      });
      return;
    }

    if (styleId === 'magic_sparkle') {
      // Crisp 8-bit chiptune square-wave level-up fanfare
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, now);
      filter.connect(master);

      const notes = [
        { t: 0.0, f: 523.25, dur: 0.075 },
        { t: 0.07, f: 659.25, dur: 0.075 },
        { t: 0.14, f: 783.99, dur: 0.075 },
        { t: 0.21, f: 1046.5, dur: 0.24 },
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        g.gain.setValueAtTime(0.001, now + n.t);
        g.gain.linearRampToValueAtTime(0.09, now + n.t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.dur);
        osc.connect(g);
        g.connect(filter);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.dur + 0.02);
      });
      return;
    }

    if (styleId === 'fox_fanfare') {
      // Warm Lo-Fi Rhodes electric piano chord swell (Fmaj9)
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(680, now + 1.0);
      filter.connect(master);

      const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
      chord.forEach((freq, idx) => {
        const start = now + idx * 0.022;
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const g = ctx.createGain();
        oscA.type = 'triangle';
        oscB.type = 'sawtooth';
        oscA.frequency.setValueAtTime(freq, start);
        oscB.frequency.setValueAtTime(freq * 1.004, start);
        g.gain.setValueAtTime(0.0008, start);
        g.gain.linearRampToValueAtTime(0.065, start + 0.045);
        g.gain.exponentialRampToValueAtTime(0.0006, start + 1.05);
        oscA.connect(g);
        oscB.connect(g);
        g.connect(filter);
        oscA.start(start);
        oscB.start(start);
        oscA.stop(start + 1.1);
        oscB.stop(start + 1.1);
      });
      return;
    }

    if (styleId === 'harp_breeze') {
      // Silky plucked harp glissando with gentle delay echo
      const delay = ctx.createDelay(0.4);
      delay.delayTime.setValueAtTime(0.11, now);
      const dg = ctx.createGain();
      dg.gain.setValueAtTime(0.28, now);
      delay.connect(dg);
      dg.connect(master);

      const notes = [329.63, 392.0, 493.88, 587.33, 783.99, 987.77];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.048;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.11, start + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0005, start + 0.65);
        osc.connect(g);
        g.connect(master);
        g.connect(delay);
        osc.start(start);
        osc.stop(start + 0.7);
      });
      return;
    }

    // Default: crystal_kalimba — FM metallic bell shimmer + warm sine body
    const notes = [
      { t: 0, f: 523.25 },
      { t: 0.09, f: 783.99 },
      { t: 0.18, f: 1046.5 },
    ];
    notes.forEach((n) => {
      const start = now + n.t;
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const g = ctx.createGain();

      carrier.type = 'sine';
      mod.type = 'sine';
      carrier.frequency.setValueAtTime(n.f, start);
      mod.frequency.setValueAtTime(n.f * 2.756, start);

      modGain.gain.setValueAtTime(n.f * 0.9, start);
      modGain.gain.exponentialRampToValueAtTime(0.01, start + 0.14);

      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 0.62);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(g);
      g.connect(master);
      mod.start(start);
      carrier.start(start);
      mod.stop(start + 0.66);
      carrier.stop(start + 0.66);
    });
  } catch {
    // Ignore autoplay blocks gracefully.
  }
}

/** Directly plays any specific studio sound effect by style ID (used both in tests & cues). */
export function playSoundByStyle(styleId: SoundStyleId, enabled: boolean): void {
  if (!enabled) return;
  if (Platform.OS !== 'web') {
    void triggerHaptic(styleId === 'fox_fanfare' || styleId === 'magic_sparkle' ? 'success' : 'light');
    void playNativeWavStyle(styleId);
    return;
  }
  playWebRichPattern(styleId);
}

/** Maps planner events (task, pomodoro, mood, reminder, levelUp) to rich sound effects. */
export function playCelebrationSound(
  kind: SoundCueKind,
  enabled: boolean,
  preferredStyle: SoundStyleId = 'crystal_kalimba'
): void {
  if (!enabled) return;
  if (kind === 'pomodoro') {
    playSoundByStyle(preferredStyle === 'zen_bell' ? 'zen_bell' : 'fox_fanfare', true);
    return;
  }
  if (kind === 'levelUp') {
    playSoundByStyle('magic_sparkle', true);
    return;
  }
  if (kind === 'reminder') {
    playSoundByStyle(preferredStyle === 'zen_bell' ? 'zen_bell' : 'harp_breeze', true);
    return;
  }
  if (kind === 'mood') {
    playSoundByStyle('cozy_pop', true);
    return;
  }
  playSoundByStyle(preferredStyle, true);
}

export function playCompletionChime(enabled: boolean, preferredStyle: SoundStyleId = 'crystal_kalimba'): void {
  playCelebrationSound('pomodoro', enabled, preferredStyle);
}
