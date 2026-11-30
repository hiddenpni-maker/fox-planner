import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { sanitizeFileName } from './security';
import { isSafeHttpsUrl } from './updater';

export type StudyMusicCategory = 'lofi' | 'classical' | 'chill' | 'custom';

export interface StudyMusicTrack {
  id: string;
  title: string;
  subtitleFa: string;
  subtitleEn: string;
  url: string;
  category: StudyMusicCategory;
  source: 'radiobrowser' | 'local' | 'custom_url';
  isLiveStream: boolean;
}

const CUSTOM_TRACKS_STORAGE_KEY = 'fox_custom_study_tracks_v1';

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
  'https://nl1.api.radio-browser.info',
];

const CATEGORY_TAG_MAP: Record<'lofi' | 'classical' | 'chill', string> = {
  lofi: 'lofi',
  classical: 'classical',
  chill: 'chillout',
};

const BLOCKED_KEYWORDS = ['somafm', 'amapiano', 'christmas', 'xmas', 'news', 'talk', 'sport'];

/**
 * Fetches live, free, high-uptime European/Global HTTPS study streams from Radio Browser API.
 * Strictly filters out blocked/non-study/duplicate stations so playback works reliably.
 */
export async function fetchFreeStudyStations(
  category: 'lofi' | 'classical' | 'chill'
): Promise<StudyMusicTrack[]> {
  const tag = CATEGORY_TAG_MAP[category];
  for (const host of RADIO_BROWSER_SERVERS) {
    try {
      const url = `${host}/json/stations/search?tag=${encodeURIComponent(tag)}&hidebroken=true&order=votes&reverse=true&limit=45`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const rows = (await res.json()) as RadioBrowserStation[];
      const seenUrls = new Set<string>();
      const seenNames = new Set<string>();
      const tracks: StudyMusicTrack[] = [];

      for (const st of rows) {
        const streamUrl = (st.url_resolved ?? '').trim();
        const codec = (st.codec ?? '').toUpperCase();
        const rawName = (st.name ?? '').trim();
        const lowerCombined = `${rawName} ${streamUrl} ${st.tags ?? ''}`.toLowerCase();

        if (!rawName || !streamUrl.startsWith('https://')) continue;
        if (st.lastcheckok === 0) continue;
        if (codec && !['MP3', 'AAC', 'AAC+'].includes(codec)) continue;
        if (BLOCKED_KEYWORDS.some((bad) => lowerCombined.includes(bad))) continue;

        const normName = rawName.toLowerCase().replace(/\s+/g, ' ');
        if (seenUrls.has(streamUrl) || seenNames.has(normName)) continue;
        seenUrls.add(streamUrl);
        seenNames.add(normName);

        const cleanName = rawName.slice(0, 48);
        const bitrateLabel = st.bitrate ? `${st.bitrate} kbps` : 'Live';
        const country = st.country ? `${st.country} • ` : '';
        tracks.push({
          id: `rb-${st.stationuuid || tracks.length}`,
          title: cleanName,
          subtitleFa: `${country}${codec || 'MP3'} • ${bitrateLabel}`,
          subtitleEn: `${country}${codec || 'MP3'} • ${bitrateLabel}`,
          url: streamUrl,
          category,
          source: 'radiobrowser',
          isLiveStream: true,
        });
        if (tracks.length >= 18) break;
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
        return { ok: false, error: 'پخش صدا در این مرورگر پشتیبانی نمی‌شود.' };
      }
      const el = new AudioCtor(track.url);
      el.volume = currentVolume;
      el.loop = !track.isLiveStream;
      webAudio = el;

      // Fast 6.5s timeout so unreachable streams fail cleanly instead of hanging
      await Promise.race([
        el.play(),
        new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('timeout')), 6500)),
      ]);
      return { ok: true };
    } catch {
      stopStudyTrack();
      return { ok: false, error: 'این ایستگاه الان پاسخ نداد؛ ایستگاه بعدی را امتحان کن.' };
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
