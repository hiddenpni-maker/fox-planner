import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { sanitizeFileName } from './security';
import { isSafeHttpsUrl } from './updater';

export type StudyMusicCategory = 'curated' | 'lofi' | 'piano' | 'ambient' | 'custom';

export interface StudyMusicTrack {
  id: string;
  title: string;
  subtitleFa: string;
  subtitleEn: string;
  url: string;
  category: StudyMusicCategory;
  source: 'somafm' | 'radiobrowser' | 'local' | 'custom_url';
  isLiveStream: boolean;
}

const CUSTOM_TRACKS_STORAGE_KEY = 'fox_custom_study_tracks_v1';

/**
 * Curated, 100% free, ad-free, listener-supported SomaFM direct HTTPS MP3 study streams.
 * Reliable globally on both Web (HTML5 Audio) and Android/iOS (expo-audio).
 */
export const CURATED_STUDY_TRACKS: StudyMusicTrack[] = [
  {
    id: 'somafm-groovesalad',
    title: 'Groove Salad',
    subtitleFa: 'چیل‌اوت و الکترونیک نرم برای تمرکز روزانه',
    subtitleEn: 'Ambient & downtempo chill beats for daily focus',
    url: 'https://ice2.somafm.com/groovesalad-128-mp3',
    category: 'curated',
    source: 'somafm',
    isLiveStream: true,
  },
  {
    id: 'somafm-dronezone',
    title: 'Drone Zone',
    subtitleFa: 'امبینت عمیق و بی‌کلام برای مطالعه سنگین',
    subtitleEn: 'Deep atmospheric space ambient with minimal beats',
    url: 'https://ice2.somafm.com/dronezone-128-mp3',
    category: 'curated',
    source: 'somafm',
    isLiveStream: true,
  },
  {
    id: 'somafm-deepspaceone',
    title: 'Deep Space One',
    subtitleFa: 'فضای کیهانی آرام بدون کلام (مناسب تمرکز عمیق)',
    subtitleEn: 'Deep space electronic ambient for deep work',
    url: 'https://ice2.somafm.com/deepspaceone-128-mp3',
    category: 'curated',
    source: 'somafm',
    isLiveStream: true,
  },
  {
    id: 'somafm-fluid',
    title: 'Fluid Instrumental',
    subtitleFa: 'ریتم‌های لو-فای و بی‌کلام مدرن',
    subtitleEn: 'Instrumental hip-hop, future soul & liquid beats',
    url: 'https://ice2.somafm.com/fluid-128-mp3',
    category: 'curated',
    source: 'somafm',
    isLiveStream: true,
  },
  {
    id: 'somafm-spacestation',
    title: 'Space Station Soma',
    subtitleFa: 'ریتم متعادل برای حل تمرین و کدنویسی',
    subtitleEn: 'Mid-tempo electronic beats for coding & problem solving',
    url: 'https://ice2.somafm.com/spacestation-128-mp3',
    category: 'curated',
    source: 'somafm',
    isLiveStream: true,
  },
  {
    id: 'somafm-gsclassic',
    title: 'Groove Salad Classic',
    subtitleFa: 'مجموعه چیل کلاسیک آرامش‌بخش',
    subtitleEn: 'Classic early-2000s chilled ambient grooves',
    url: 'https://ice2.somafm.com/gsclassic-128-mp3',
    category: 'curated',
    source: 'somafm',
    isLiveStream: true,
  },
  {
    id: 'somafm-lush',
    title: 'Lush Mellow',
    subtitleFa: 'ملودی‌های لطیف و آرام برای استراحت بین پومودورو',
    subtitleEn: 'Soft, dreamy mellow melodies for gentle study',
    url: 'https://ice2.somafm.com/lush-128-mp3',
    category: 'curated',
    source: 'somafm',
    isLiveStream: true,
  },
];

interface RadioBrowserStation {
  stationuuid?: string;
  name?: string;
  url_resolved?: string;
  codec?: string;
  bitrate?: number;
  tags?: string;
  country?: string;
  lastcheckok?: number;
}

const RADIO_BROWSER_SERVERS = [
  'https://de1.api.radio-browser.info',
  'https://fr1.api.radio-browser.info',
];

const CATEGORY_TAG_MAP: Record<'lofi' | 'piano' | 'ambient', string> = {
  lofi: 'lofi',
  piano: 'piano',
  ambient: 'ambient',
};

/**
 * Fetches live, free, public-domain online study radio stations from Radio Browser API
 * (no API key required, filtered strictly to working HTTPS MP3/AAC streams).
 */
export async function fetchFreeStudyStations(
  category: 'lofi' | 'piano' | 'ambient'
): Promise<StudyMusicTrack[]> {
  const tag = CATEGORY_TAG_MAP[category];
  for (const host of RADIO_BROWSER_SERVERS) {
    try {
      const url = `${host}/json/stations/search?tag=${encodeURIComponent(tag)}&hidebroken=true&order=votes&reverse=true&limit=24`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const rows = (await res.json()) as RadioBrowserStation[];
      const seenUrls = new Set<string>();
      const tracks: StudyMusicTrack[] = [];

      for (const st of rows) {
        const streamUrl = (st.url_resolved ?? '').trim();
        const codec = (st.codec ?? '').toUpperCase();
        if (!streamUrl.startsWith('https://')) continue;
        if (st.lastcheckok === 0) continue;
        if (codec && !['MP3', 'AAC', 'AAC+', 'OGG'].includes(codec)) continue;
        if (seenUrls.has(streamUrl)) continue;
        seenUrls.add(streamUrl);

        const cleanName = (st.name ?? 'Study Radio').trim().slice(0, 52);
        const bitrateLabel = st.bitrate ? `${st.bitrate} kbps` : 'Live';
        tracks.push({
          id: `rb-${st.stationuuid || tracks.length}`,
          title: cleanName || 'Focus Radio',
          subtitleFa: `${st.country ? `${st.country} • ` : ''}${codec || 'MP3'} • ${bitrateLabel}`,
          subtitleEn: `${st.country ? `${st.country} • ` : ''}${codec || 'MP3'} • ${bitrateLabel}`,
          url: streamUrl,
          category,
          source: 'radiobrowser',
          isLiveStream: true,
        });
        if (tracks.length >= 16) break;
      }

      if (tracks.length > 0) return tracks;
    } catch {
      // Try next mirror server gracefully
    }
  }
  return [];
}

/** Loads user's saved custom local tracks & custom stream URLs from AsyncStorage. */
export async function loadCustomStudyTracks(): Promise<StudyMusicTrack[]> {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_TRACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StudyMusicTrack =>
        Boolean(item && typeof item === 'object' && typeof (item as StudyMusicTrack).url === 'string')
    );
  } catch {
    return [];
  }
}

export async function saveCustomStudyTracks(tracks: StudyMusicTrack[]): Promise<void> {
  try {
    await AsyncStorage.setItem(CUSTOM_TRACKS_STORAGE_KEY, JSON.stringify(tracks));
  } catch {
    // Ignore storage quota errors gracefully.
  }
}

/** Lets the user pick an MP3/WAV/M4A/OGG music file from their phone or computer. */
export async function pickLocalAudioTrack(): Promise<StudyMusicTrack | null> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'audio/*',
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return null;

    const asset = result.assets[0];
    let finalUri = asset.uri;
    const rawName = asset.name || 'custom-music.mp3';

    if (Platform.OS !== 'web') {
      try {
        const musicDir = new Directory(Paths.document, 'fox-music');
        if (!musicDir.exists) {
          musicDir.create({ intermediates: true, idempotent: true });
        }
        const safeName = `${Date.now()}_${sanitizeFileName(rawName, 'mp3')}`;
        const src = new File(asset.uri);
        const dst = new File(musicDir, safeName);
        await src.copy(dst);
        finalUri = dst.uri;
      } catch {
        finalUri = asset.uri;
      }
    }

    const displayTitle = rawName.replace(/\.(mp3|wav|m4a|ogg|aac|flac)$/i, '').slice(0, 48);
    return {
      id: `local-${Date.now()}`,
      title: displayTitle || 'موسیقی دلخواه',
      subtitleFa: 'فایل صوتی شخصی روی دستگاه',
      subtitleEn: 'Local audio file on device',
      url: finalUri,
      category: 'custom',
      source: 'local',
      isLiveStream: false,
    };
  } catch {
    return null;
  }
}

export function createCustomStreamTrack(title: string, rawUrl: string): StudyMusicTrack | null {
  const url = rawUrl.trim();
  if (!isSafeHttpsUrl(url)) return null;
  const cleanTitle = title.trim().slice(0, 48) || 'استریم موسیقی دلخواه';
  return {
    id: `url-${Date.now()}`,
    title: cleanTitle,
    subtitleFa: 'لینک پخش آنلاین شخصی',
    subtitleEn: 'Custom HTTPS audio stream',
    url,
    category: 'custom',
    source: 'custom_url',
    isLiveStream: true,
  };
}

// ============================================================================
// Unified Cross-Platform Study Music Playback Engine (Web HTML5 Audio + Native expo-audio)
// ============================================================================

type WebAudioElement = {
  src: string;
  loop: boolean;
  volume: number;
  play: () => Promise<void>;
  pause: () => void;
};

let webAudio: WebAudioElement | null = null;
let nativePlayer: AudioPlayer | null = null;
let currentTrack: StudyMusicTrack | null = null;
let currentVolume = 0.7;
let nativeModeSet = false;

export function getActiveStudyTrack(): StudyMusicTrack | null {
  return currentTrack;
}

export function stopStudyTrack(): void {
  if (webAudio) {
    try {
      webAudio.pause();
      webAudio.src = '';
    } catch {
      // Ignore cleanup errors.
    }
    webAudio = null;
  }
  if (nativePlayer) {
    try {
      nativePlayer.pause();
      nativePlayer.remove();
    } catch {
      // Ignore cleanup errors.
    }
    nativePlayer = null;
  }
  currentTrack = null;
}

export function setStudyMusicVolume(volume: number): void {
  const clamped = Math.max(0.05, Math.min(1, volume));
  currentVolume = clamped;
  if (webAudio) {
    webAudio.volume = clamped;
  }
  if (nativePlayer) {
    nativePlayer.volume = clamped;
  }
}

export async function playStudyTrack(track: StudyMusicTrack): Promise<{ ok: true } | { ok: false; error: string }> {
  stopStudyTrack();
  currentTrack = track;

  if (Platform.OS === 'web') {
    try {
      const AudioCtor = (globalThis as unknown as { Audio?: new (src: string) => WebAudioElement }).Audio;
      if (!AudioCtor) {
        currentTrack = null;
        return { ok: false, error: 'Browser audio unavailable' };
      }
      const el = new AudioCtor(track.url);
      el.volume = currentVolume;
      el.loop = !track.isLiveStream;
      webAudio = el;
      await el.play();
      return { ok: true };
    } catch {
      stopStudyTrack();
      return { ok: false, error: 'پخش این ایستگاه/فایل انجام نشد. اینترنت یا ایستگاه دیگری را امتحان کن.' };
    }
  }

  try {
    if (!nativeModeSet) {
      nativeModeSet = true;
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
      }).catch(() => {});
    }
    const player = createAudioPlayer(track.url);
    player.volume = currentVolume;
    player.loop = !track.isLiveStream;
    nativePlayer = player;
    player.play();
    return { ok: true };
  } catch {
    stopStudyTrack();
    return { ok: false, error: 'پخش این فایل یا استریم روی دستگاه انجام نشد.' };
  }
}
