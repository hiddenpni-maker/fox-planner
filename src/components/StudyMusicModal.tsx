import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useFoxStore } from '../store/FoxStoreContext';
import { stopAmbientSound } from '../utils/ambientAudio';
import {
  createCustomStreamTrack,
  fetchFreeStudyStations,
  loadCustomStudyTracks,
  pickLocalAudioTrack,
  playStudyTrack,
  saveCustomStudyTracks,
  setStudyMusicVolume,
  stopStudyTrack,
  type StudyMusicCategory,
  type StudyMusicTrack,
} from '../utils/studyMusicPlayer';
import { Text, TextInput } from './FoxText';

interface StudyMusicModalProps {
  visible: boolean;
  activeTrack: StudyMusicTrack | null;
  onActiveTrackChange: (track: StudyMusicTrack | null) => void;
  onStopAmbient: () => void;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: StudyMusicCategory; icon: string; fa: string; en: string }> = [
  { id: 'lofi', icon: 'headset-outline', fa: 'Lo-Fi و مطالعه', en: 'Lo-Fi' },
  { id: 'chill', icon: 'planet-outline', fa: 'چیل و امبینت', en: 'Chill & Ambient' },
  { id: 'classical', icon: 'musical-notes-outline', fa: 'کلاسیک و بی‌کلام', en: 'Classical' },
  { id: 'custom', icon: 'folder-open-outline', fa: 'آهنگ‌های من', en: 'My Music' },
];

export function StudyMusicModal({
  visible,
  activeTrack,
  onActiveTrackChange,
  onStopAmbient,
  onClose,
}: StudyMusicModalProps) {
  const { theme, state, isRTL } = useFoxStore();
  const { isWide } = useResponsiveLayout();
  const lang = state.language;

  const [category, setCategory] = useState<StudyMusicCategory>('lofi');
  const [onlineCache, setOnlineCache] = useState<Partial<Record<'lofi' | 'classical' | 'chill', StudyMusicTrack[]>>>({});
  const [loadingList, setLoadingList] = useState(false);
  const [customTracks, setCustomTracks] = useState<StudyMusicTrack[]>([]);
  const [playingLoadingId, setPlayingLoadingId] = useState<string | null>(null);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState('');
  const [volumeLevel, setVolumeLevel] = useState<'low' | 'mid' | 'high'>('mid');

  const [urlFormOpen, setUrlFormOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customUrl, setCustomUrl] = useState('');

  useEffect(() => {
    if (!visible) return;
    void loadCustomStudyTracks().then(setCustomTracks);
  }, [visible]);

  useEffect(() => {
    if (!visible || category === 'custom') return;
    if (onlineCache[category]?.length) return;

    let cancelled = false;
    setLoadingList(true);
    setErrorMsg('');
    void fetchFreeStudyStations(category).then((list) => {
      if (cancelled) return;
      setOnlineCache((prev) => ({ ...prev, [category]: list }));
      setLoadingList(false);
      if (list.length === 0) {
        setErrorMsg(
          lang === 'fa'
            ? 'لیست ایستگاه‌های آنلاین دریافت نشد؛ اتصال اینترنت را بررسی کن یا از «آهنگ‌های من» استفاده کن.'
            : 'Could not load online stations. Check internet or use My Music.'
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visible, category, onlineCache, lang]);

  const displayedTracks: StudyMusicTrack[] =
    category === 'custom' ? customTracks : onlineCache[category] ?? [];

  const handleTogglePlay = async (track: StudyMusicTrack) => {
    setErrorMsg('');
    if (activeTrack?.id === track.id) {
      stopStudyTrack();
      onActiveTrackChange(null);
      return;
    }

    stopAmbientSound();
    onStopAmbient();

    setPlayingLoadingId(track.id);
    const res = await playStudyTrack(track);
    setPlayingLoadingId(null);

    if (res.ok) {
      setFailedIds((prev) => ({ ...prev, [track.id]: false }));
      onActiveTrackChange(track);
    } else {
      setFailedIds((prev) => ({ ...prev, [track.id]: true }));
      onActiveTrackChange(null);
      setErrorMsg(res.error);
    }
  };

  const handlePlayNextWorking = async () => {
    const candidates = displayedTracks.filter((t) => !failedIds[t.id] && t.id !== activeTrack?.id);
    if (candidates.length > 0) {
      await handleTogglePlay(candidates[0]);
    }
  };

  const handlePickLocalFile = async () => {
    setErrorMsg('');
    const track = await pickLocalAudioTrack();
    if (!track) return;
    const next = [track, ...customTracks];
    setCustomTracks(next);
    await saveCustomStudyTracks(next);
    setCategory('custom');
    await handleTogglePlay(track);
  };

  const handleAddCustomUrl = async () => {
    setErrorMsg('');
    const track = createCustomStreamTrack(customTitle, customUrl);
    if (!track) {
      setErrorMsg(
        lang === 'fa'
          ? 'لطفاً یک لینک معتبر HTTPS (مثل لینک مستقیم MP3 یا رادیو) وارد کن.'
          : 'Please enter a valid HTTPS audio/stream URL.'
      );
      return;
    }
    const next = [track, ...customTracks];
    setCustomTracks(next);
    await saveCustomStudyTracks(next);
    setCustomTitle('');
    setCustomUrl('');
    setUrlFormOpen(false);
    await handleTogglePlay(track);
  };

  const handleDeleteCustom = async (id: string) => {
    if (activeTrack?.id === id) {
      stopStudyTrack();
      onActiveTrackChange(null);
    }
    const next = customTracks.filter((t) => t.id !== id);
    setCustomTracks(next);
    await saveCustomStudyTracks(next);
  };

  const handleSelectVolume = (lvl: 'low' | 'mid' | 'high') => {
    setVolumeLevel(lvl);
    setStudyMusicVolume(lvl === 'low' ? 0.3 : lvl === 'mid' ? 0.65 : 1.0);
  };

  return (
    <Modal visible={visible} transparent={isWide} animationType={isWide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={isWide ? styles.desktopBackdrop : { flex: 1 }}>
        <View
          style={[
            styles.container,
            { backgroundColor: theme.bg },
            isWide ? [styles.desktopDialog, { borderColor: theme.border }] : null,
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              { backgroundColor: theme.surface, borderBottomColor: theme.border, flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View style={[styles.headerIcon, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name="musical-notes" size={20} color={theme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text rawTone style={{ color: theme.text, fontSize: 15.5, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                  {lang === 'fa' ? 'موسیقی مطالعه و تمرکز (رایگان)' : 'Study & Focus Music Library'}
                </Text>
                <Text rawTone style={{ color: theme.textMuted, fontSize: 11.5, textAlign: isRTL ? 'right' : 'left' }}>
                  {lang === 'fa' ? 'پخش آنلاین رایگان Lo-Fi و کلاسیک + افزودن آهنگ‌های شخصی' : 'Free online Lo-Fi & Classical + your local tracks'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
            >
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          {/* Active Now Playing Strip */}
          {activeTrack ? (
            <View
              style={[
                styles.nowPlayingBar,
                {
                  backgroundColor: theme.primarySoft,
                  borderBottomColor: theme.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Ionicons name="radio" size={18} color={theme.primary} />
              <View style={{ flex: 1 }}>
                <Text rawTone numberOfLines={1} style={{ color: theme.text, fontSize: 13, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                  {activeTrack.title}
                </Text>
                <Text rawTone style={{ color: theme.primary, fontSize: 11, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' }}>
                  {lang === 'fa' ? 'در حال پخش...' : 'Now playing...'}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 4 }}>
                {(['low', 'mid', 'high'] as const).map((lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    onPress={() => handleSelectVolume(lvl)}
                    style={{
                      paddingHorizontal: 7,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: volumeLevel === lvl ? theme.primary : theme.surface,
                    }}
                  >
                    <Text rawTone style={{ color: volumeLevel === lvl ? '#FFFFFF' : theme.textSecondary, fontSize: 10, fontWeight: '800' }}>
                      {lvl === 'low' ? '۳۰٪' : lvl === 'mid' ? '۶۵٪' : '۱۰۰٪'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                onPress={() => {
                  stopStudyTrack();
                  onActiveTrackChange(null);
                }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: theme.dangerSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="stop" size={16} color={theme.danger} />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Wrapped Category Tabs — all 4 tabs visible at once! */}
          <View style={[styles.catWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setCategory(cat.id)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: active ? theme.primary : theme.surface,
                      borderColor: active ? theme.primary : theme.border,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Ionicons name={cat.icon as never} size={14} color={active ? '#FFFFFF' : theme.textSecondary} />
                  <Text rawTone style={{ color: active ? '#FFFFFF' : theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
                    {lang === 'fa' ? cat.fa : cat.en}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Error Banner with 1-tap Next Station */}
          {errorMsg ? (
            <View
              style={{
                marginHorizontal: 14,
                marginBottom: 8,
                padding: 10,
                borderRadius: 14,
                backgroundColor: theme.dangerSoft,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <Text rawTone style={{ color: theme.danger, fontSize: 12, fontWeight: '700', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
                {errorMsg}
              </Text>
              {displayedTracks.length > 1 ? (
                <TouchableOpacity
                  onPress={() => void handlePlayNextWorking()}
                  style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: theme.primary }}
                >
                  <Text rawTone style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                    {lang === 'fa' ? 'ایستگاه بعدی' : 'Try Next'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {/* Track List */}
          <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
            {category === 'custom' ? (
              <View style={{ gap: 10, marginBottom: 6 }}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => void handlePickLocalFile()}
                    style={[styles.uploadBtn, { backgroundColor: theme.primary, flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  >
                    <Ionicons name="cloud-upload-outline" size={17} color="#FFFFFF" />
                    <Text rawTone style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' }}>
                      {lang === 'fa' ? 'افزودن فایل موسیقی (MP3/WAV)' : 'Add Audio File'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setUrlFormOpen((v) => !v)}
                    style={[
                      styles.uploadBtn,
                      {
                        backgroundColor: theme.surfaceElevated,
                        borderColor: theme.border,
                        borderWidth: 1,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <Ionicons name="link-outline" size={16} color={theme.primary} />
                    <Text rawTone style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>
                      {lang === 'fa' ? 'لینک آنلاین' : 'Stream URL'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {urlFormOpen ? (
                  <View style={[styles.urlBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <TextInput
                      rawTone
                      value={customTitle}
                      onChangeText={setCustomTitle}
                      placeholder={lang === 'fa' ? 'نام آهنگ یا ایستگاه رادیو...' : 'Track or station title...'}
                      placeholderTextColor={theme.textMuted}
                      style={[styles.urlInput, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, color: theme.text, textAlign: isRTL ? 'right' : 'left' }]}
                    />
                    <TextInput
                      rawTone
                      value={customUrl}
                      onChangeText={setCustomUrl}
                      placeholder="https://example.com/study-stream.mp3"
                      placeholderTextColor={theme.textMuted}
                      autoCapitalize="none"
                      style={[styles.urlInput, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, color: theme.text }]}
                    />
                    <TouchableOpacity
                      onPress={() => void handleAddCustomUrl()}
                      style={[styles.uploadBtn, { backgroundColor: theme.success }]}
                    >
                      <Text rawTone style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' }}>
                        {lang === 'fa' ? 'ذخیره و پخش' : 'Save & Play'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ) : null}

            {loadingList ? (
              <View style={{ paddingVertical: 40, alignItems: 'center', gap: 10 }}>
                <ActivityIndicator size="large" color={theme.primary} />
                <Text rawTone style={{ color: theme.textMuted, fontSize: 12.5, fontWeight: '700' }}>
                  {lang === 'fa' ? 'در حال دریافت ایستگاه‌های رایگان...' : 'Loading free study stations...'}
                </Text>
              </View>
            ) : displayedTracks.length === 0 ? (
              <View style={{ paddingVertical: 36, alignItems: 'center', gap: 8 }}>
                <Ionicons name="musical-notes-outline" size={34} color={theme.textMuted} />
                <Text rawTone style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
                  {category === 'custom'
                    ? lang === 'fa'
                      ? 'هنوز موسیقی دلخواهی اضافه نکردی؛ از دکمه بالا فایل MP3 انتخاب کن یا لینک بگذار.'
                      : 'No custom tracks yet. Tap above to add an MP3 file or stream URL.'
                    : lang === 'fa'
                    ? 'ایستگاهی پیدا نشد.'
                    : 'No stations found.'}
                </Text>
              </View>
            ) : (
              displayedTracks.map((track) => {
                const isPlaying = activeTrack?.id === track.id;
                const isBusy = playingLoadingId === track.id;
                const isFailed = Boolean(failedIds[track.id]);
                return (
                  <TouchableOpacity
                    key={track.id}
                    activeOpacity={0.82}
                    onPress={() => void handleTogglePlay(track)}
                    style={[
                      styles.trackRow,
                      {
                        backgroundColor: isPlaying ? theme.primarySoft : theme.surface,
                        borderColor: isPlaying ? theme.primary : isFailed ? `${theme.danger}55` : theme.border,
                        opacity: isFailed ? 0.6 : 1,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.playCircle,
                        { backgroundColor: isPlaying ? theme.primary : theme.surfaceElevated },
                      ]}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={isPlaying ? '#FFFFFF' : theme.primary} />
                      ) : (
                        <Ionicons
                          name={isPlaying ? 'pause' : 'play'}
                          size={16}
                          color={isPlaying ? '#FFFFFF' : theme.primary}
                        />
                      )}
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text
                        rawTone
                        numberOfLines={1}
                        style={{
                          color: isPlaying ? theme.primary : theme.text,
                          fontSize: 13.5,
                          fontWeight: '900',
                          textAlign: isRTL ? 'right' : 'left',
                        }}
                      >
                        {track.title}
                      </Text>
                      <Text
                        rawTone
                        numberOfLines={1}
                        style={{
                          color: isFailed ? theme.danger : theme.textMuted,
                          fontSize: 11.5,
                          marginTop: 2,
                          textAlign: isRTL ? 'right' : 'left',
                        }}
                      >
                        {isFailed
                          ? lang === 'fa'
                            ? 'در دسترس نبود • ایستگاه دیگری بزن'
                            : 'Unavailable • try another'
                          : lang === 'fa'
                          ? track.subtitleFa
                          : track.subtitleEn}
                      </Text>
                    </View>

                    {track.category === 'custom' ? (
                      <TouchableOpacity
                        onPress={() => void handleDeleteCustom(track.id)}
                        style={{ padding: 6 }}
                      >
                        <Ionicons name="trash-outline" size={16} color={theme.danger} />
                      </TouchableOpacity>
                    ) : (
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: isPlaying ? theme.primary : theme.surfaceElevated,
                        }}
                      >
                        <Text rawTone style={{ color: isPlaying ? '#FFFFFF' : theme.textMuted, fontSize: 10, fontWeight: '800' }}>
                          {isPlaying ? (lang === 'fa' ? 'پخش' : 'LIVE') : 'MP3'}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  desktopBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  desktopDialog: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
  },
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowPlayingBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  catWrap: {
    flexWrap: 'wrap',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    alignItems: 'center',
  },
  catChip: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 32,
    gap: 8,
  },
  uploadBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  urlBox: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  urlInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12.5,
  },
  trackRow: {
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  playCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
