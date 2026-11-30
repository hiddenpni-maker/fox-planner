import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Text, TextInput } from '../components/FoxText';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { FoxMascot } from '../components/FoxMascot';
import { FoxMoodBadge } from '../components/FoxMoodBadge';
import { SectionHelpButton } from '../components/SectionHelpButton';
import { getSmartBreakTip } from '../data/wellnessGuides';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { localizeDigits } from '../i18n/translations';
import { useFoxStore } from '../store/FoxStoreContext';
import type { PomodoroPhase } from '../types/planner';
import { toDateKey } from '../utils/dateUtils';
import { getFoxRank, getMoodPomodoroRecommendation } from '../utils/rewards';
import { StudyMusicModal } from '../components/StudyMusicModal';
import { AMBIENT_SOUND_OPTIONS, type AmbientSoundId, startAmbientSound, stopAmbientSound } from '../utils/ambientAudio';
import { getActiveStudyTrack, stopStudyTrack, type StudyMusicTrack } from '../utils/studyMusicPlayer';

const RING_SIZE = 248;
const STROKE_WIDTH = 12;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const ZEN_RING_SIZE = 300;
const ZEN_STROKE = 14;
const ZEN_RADIUS = (ZEN_RING_SIZE - ZEN_STROKE) / 2;
const ZEN_CIRCUMFERENCE = 2 * Math.PI * ZEN_RADIUS;

export function PomodoroScreen() {
  const {
    state,
    theme,
    strings,
    isRTL,
    pomodoro,
    setPomodoroPhase,
    togglePomodoroRunning,
    resetPomodoro,
    completeCurrentPhase,
    selectPomodoroLink,
    incrementDistraction,
    updatePomodoroSettings,
  } = useFoxStore();

  const { isWide, modalMaxWidth } = useResponsiveLayout();
  const lang = state.language;
  const todayKey = toDateKey();

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [ambientId, setAmbientId] = useState<AmbientSoundId>('none');
  const [musicModalOpen, setMusicModalOpen] = useState(false);
  const [activeMusicTrack, setActiveMusicTrack] = useState<StudyMusicTrack | null>(() => getActiveStudyTrack());

  const [focusMinsStr, setFocusMinsStr] = useState(String(state.pomodoroSettings.focusMinutes));
  const [shortMinsStr, setShortMinsStr] = useState(String(state.pomodoroSettings.shortBreakMinutes));
  const [longMinsStr, setLongMinsStr] = useState(String(state.pomodoroSettings.longBreakMinutes));
  const [roundsStr, setRoundsStr] = useState(String(state.pomodoroSettings.roundsBeforeLongBreak));

  const foxRank = useMemo(() => getFoxRank(state.foxPoints), [state.foxPoints]);
  const todayMood = useMemo(
    () => state.moodLogs.find((m) => m.dateKey === todayKey),
    [state.moodLogs, todayKey]
  );
  const moodRecommendation = useMemo(
    () => (todayMood ? getMoodPomodoroRecommendation(todayMood.score) : null),
    [todayMood]
  );

  const mins = Math.floor(pomodoro.secondsLeft / 60);
  const secs = pomodoro.secondsLeft % 60;
  const formattedTime = localizeDigits(
    `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    lang
  );

  const progress =
    pomodoro.totalPhaseSeconds > 0
      ? Math.max(0, Math.min(1, 1 - pomodoro.secondsLeft / pomodoro.totalPhaseSeconds))
      : 0;
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  const zenDashoffset = ZEN_CIRCUMFERENCE * (1 - progress);

  const phaseColor =
    pomodoro.phase === 'focus'
      ? theme.primary
      : pomodoro.phase === 'shortBreak'
      ? theme.success
      : theme.info;

  const linkedTask = state.tasks.find((t) => t.id === pomodoro.linkedTaskId);
  const linkedSubject =
    state.subjects.find((s) => s.id === (linkedTask?.subjectId ?? pomodoro.linkedSubjectId)) ??
    state.subjects[0];

  const applyPreset = (focusMinutes: number, shortBreakMinutes: number, longBreakMinutes: number) => {
    updatePomodoroSettings({
      ...state.pomodoroSettings,
      focusMinutes,
      shortBreakMinutes,
      longBreakMinutes,
    });
  };

  const handleSaveCustom = () => {
    const f = Math.min(120, Math.max(1, parseInt(focusMinsStr, 10) || 25));
    const sb = Math.min(60, Math.max(1, parseInt(shortMinsStr, 10) || 5));
    const lb = Math.min(90, Math.max(1, parseInt(longMinsStr, 10) || 15));
    const r = Math.min(10, Math.max(2, parseInt(roundsStr, 10) || 4));
    updatePomodoroSettings({
      ...state.pomodoroSettings,
      focusMinutes: f,
      shortBreakMinutes: sb,
      longBreakMinutes: lb,
      roundsBeforeLongBreak: r,
    });
    setCustomModalOpen(false);
  };

  const handleSelectAmbient = (id: AmbientSoundId) => {
    setAmbientId(id);
    if (id === 'none') {
      stopAmbientSound();
    } else {
      startAmbientSound(id);
    }
  };

  const pendingTasks = state.tasks.filter((t) => !t.completed);
  const tipPhase = pomodoro.lastCompletedPhase === 'focus' && pomodoro.phase !== 'focus' ? pomodoro.phase : pomodoro.phase;

  const isMoodPresetActive =
    moodRecommendation !== null &&
    state.pomodoroSettings.focusMinutes === moodRecommendation.focusMinutes &&
    state.pomodoroSettings.shortBreakMinutes === moodRecommendation.shortBreakMinutes;

  const timerColumn = (
    <View style={[isWide ? styles.desktopCard : null, isWide ? { backgroundColor: theme.surface, borderColor: theme.border } : null]}>
      {/* Phase Switcher */}
      <View
        style={[
          styles.phaseBar,
          {
            backgroundColor: isWide ? theme.surfaceElevated : theme.surface,
            borderColor: theme.border,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        {([
          ['focus', strings.pomodoro.focus],
          ['shortBreak', strings.pomodoro.shortBreak],
          ['longBreak', strings.pomodoro.longBreak],
        ] as [PomodoroPhase, string][]).map(([key, label]) => {
          const active = pomodoro.phase === key;
          return (
            <TouchableOpacity
              key={key}
              onPress={() => setPomodoroPhase(key)}
              style={[
                styles.phaseTab,
                active ? { backgroundColor: phaseColor } : null,
              ]}
            >
              <Text style={[styles.phaseTabText, { color: active ? '#FFFFFF' : theme.textMuted }]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Main Timer Ring */}
      <View style={styles.ringSection}>
        <View style={styles.ringContainer}>
          <Svg width={RING_SIZE} height={RING_SIZE} style={styles.svgRing}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={theme.surfaceMuted}
              strokeWidth={STROKE_WIDTH}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={phaseColor}
              strokeWidth={STROKE_WIDTH}
              fill="none"
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.ringCenter}>
            <FoxMascot
              mood={pomodoro.phase === 'focus' ? 'focus' : 'rest'}
              size={68}
              theme={theme}
              level={foxRank.tier}
              animated={pomodoro.isRunning}
            />
            <Text style={[styles.timerDigits, { color: theme.text }]}>{formattedTime}</Text>
            <Text style={[styles.roundMeta, { color: theme.textMuted }]}>
              {strings.pomodoro.roundLabel}: {localizeDigits(pomodoro.roundNumber, lang)} /{' '}
              {localizeDigits(state.pomodoroSettings.roundsBeforeLongBreak, lang)}
            </Text>
          </View>
        </View>

        {/* Round Dots */}
        <View style={styles.roundDots}>
          {Array.from({ length: state.pomodoroSettings.roundsBeforeLongBreak }).map((_, idx) => {
            const filled = idx < pomodoro.roundNumber;
            return (
              <View
                key={idx}
                style={[
                  styles.roundDot,
                  { backgroundColor: filled ? phaseColor : theme.surfaceMuted },
                ]}
              />
            );
          })}
        </View>
      </View>

      {/* Primary Controls */}
      <View style={[styles.controlsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <TouchableOpacity
          onPress={resetPomodoro}
          style={[styles.circleControl, { backgroundColor: isWide ? theme.surfaceElevated : theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="refresh" size={22} color={theme.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={togglePomodoroRunning}
          style={[styles.playHeroBtn, { backgroundColor: phaseColor }]}
        >
          <Ionicons name={pomodoro.isRunning ? 'pause' : 'play'} size={24} color="#FFFFFF" />
          <Text style={styles.playHeroText}>
            {pomodoro.isRunning ? strings.pomodoro.pause : strings.pomodoro.start}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => completeCurrentPhase(false)}
          style={[styles.circleControl, { backgroundColor: isWide ? theme.surfaceElevated : theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="play-skip-forward" size={20} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <View style={[styles.subActionRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {pomodoro.phase === 'focus' ? (
          <TouchableOpacity
            onPress={() => completeCurrentPhase(true)}
            style={[styles.completeEarlyBtn, { borderColor: theme.border, backgroundColor: isWide ? theme.surfaceElevated : theme.surface }]}
          >
            <Ionicons name="checkmark-done-circle-outline" size={17} color={theme.success} />
            <Text style={[styles.completeEarlyText, { color: theme.success }]}>
              {strings.pomodoro.completeNow}
            </Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          onPress={() => setZenMode(true)}
          style={[styles.completeEarlyBtn, { borderColor: theme.primary, backgroundColor: theme.primarySoft }]}
        >
          <Ionicons name="expand-outline" size={16} color={theme.primary} />
          <Text style={[styles.completeEarlyText, { color: theme.primary }]}>
            {lang === 'fa' ? 'حالت Zen تمام‌صفحه' : 'Full-Screen Zen'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const controlsColumn = (
    <View style={{ gap: 12 }}>
      {/* Smart Mood-Adaptive Suggestion Banner */}
      {moodRecommendation && todayMood ? (
        <View
          style={[
            styles.smartMoodCard,
            { backgroundColor: theme.surface, borderColor: isMoodPresetActive ? theme.success : theme.primary },
          ]}
        >
          <View style={[styles.smartMoodTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <FoxMoodBadge score={todayMood.score} size={34} active />
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                {lang === 'fa'
                  ? `پیشنهاد هوشمند بر اساس حال امروز (${todayMood.labelFa})`
                  : `Smart Mood Pace (${todayMood.labelEn})`}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 11.5, marginTop: 2, lineHeight: 18, textAlign: isRTL ? 'right' : 'left' }}>
                {lang === 'fa' ? moodRecommendation.reasonFa : moodRecommendation.reasonEn}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() =>
              applyPreset(
                moodRecommendation.focusMinutes,
                moodRecommendation.shortBreakMinutes,
                moodRecommendation.longBreakMinutes
              )
            }
            disabled={isMoodPresetActive}
            style={[
              styles.applyMoodBtn,
              {
                backgroundColor: isMoodPresetActive ? theme.successSoft : theme.primarySoft,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Ionicons
              name={isMoodPresetActive ? 'checkmark-circle' : 'flash-outline'}
              size={15}
              color={isMoodPresetActive ? theme.success : theme.primary}
            />
            <Text style={{ color: isMoodPresetActive ? theme.success : theme.primary, fontSize: 12, fontWeight: '800' }}>
              {isMoodPresetActive
                ? lang === 'fa'
                  ? `ریتم ${moodRecommendation.presetNameFa} فعال است`
                  : `${moodRecommendation.presetNameEn} active`
                : lang === 'fa'
                ? `تنظیم خودکار روی ${moodRecommendation.presetNameFa}`
                : `Apply ${moodRecommendation.presetNameEn}`}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Linked Task Card */}
      <TouchableOpacity
        onPress={() => setTaskModalOpen(true)}
        style={[
          styles.linkCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        <View style={[styles.linkDot, { backgroundColor: linkedSubject.color }]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.linkLabel, { color: theme.textMuted, textAlign: isRTL ? 'right' : 'left' }]}>
            {strings.pomodoro.linkedTask} ({lang === 'fa' ? linkedSubject.nameFa : linkedSubject.nameEn})
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.linkTaskTitle, { color: theme.text, textAlign: isRTL ? 'right' : 'left' }]}
          >
            {linkedTask ? linkedTask.title : strings.pomodoro.noTaskLinked}
          </Text>
        </View>
        <Text style={[styles.chooseText, { color: theme.primary }]}>{strings.pomodoro.chooseTask}</Text>
      </TouchableOpacity>

      {/* Presets Card */}
      <View style={[styles.panelCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary, textAlign: isRTL ? 'right' : 'left' }]}>
          {strings.pomodoro.presets}
        </Text>
        <View style={[styles.presetRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {[
            { label: strings.pomodoro.presetClassic, f: 25, s: 5, l: 15 },
            { label: strings.pomodoro.presetDeep, f: 50, s: 10, l: 25 },
            { label: strings.pomodoro.presetSprint, f: 15, s: 3, l: 10 },
          ].map((p) => {
            const active =
              state.pomodoroSettings.focusMinutes === p.f &&
              state.pomodoroSettings.shortBreakMinutes === p.s;
            return (
              <TouchableOpacity
                key={p.label}
                onPress={() => applyPreset(p.f, p.s, p.l)}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: active ? theme.primarySoft : theme.surfaceElevated,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={{ color: active ? theme.primary : theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            onPress={() => {
              setFocusMinsStr(String(state.pomodoroSettings.focusMinutes));
              setShortMinsStr(String(state.pomodoroSettings.shortBreakMinutes));
              setLongMinsStr(String(state.pomodoroSettings.longBreakMinutes));
              setRoundsStr(String(state.pomodoroSettings.roundsBeforeLongBreak));
              setCustomModalOpen(true);
            }}
            style={[
              styles.presetChip,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: 5,
              },
            ]}
          >
            <Ionicons name="options-outline" size={14} color={theme.textSecondary} />
            <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
              {strings.pomodoro.customTimer}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Ambient Focus Soundscapes */}
      <View style={[styles.panelCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary, textAlign: isRTL ? 'right' : 'left' }]}>
          {lang === 'fa' ? 'صدای محیطی تمرکز (بدون نیاز به اینترنت)' : 'Ambient Focus Soundscapes'}
        </Text>
        <View style={[styles.presetRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {AMBIENT_SOUND_OPTIONS.map((opt) => {
            const active = ambientId === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                onPress={() => handleSelectAmbient(opt.id)}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: active ? theme.accentSoft : theme.surfaceElevated,
                    borderColor: active ? theme.accent : theme.border,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    gap: 5,
                  },
                ]}
              >
                <Ionicons name={opt.icon as never} size={14} color={active ? theme.accent : theme.textSecondary} />
                <Text style={{ color: active ? theme.accent : theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                  {lang === 'fa' ? opt.labelFa : opt.labelEn}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>


      {/* Online Study Music Radio & Custom Local Audio Library */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setMusicModalOpen(true)}
        style={[
          styles.panelCard,
          {
            backgroundColor: activeMusicTrack ? theme.primarySoft : theme.surface,
            borderColor: activeMusicTrack ? theme.primary : theme.border,
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: 12,
          },
        ]}
      >
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 15,
            backgroundColor: activeMusicTrack ? theme.primary : theme.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={activeMusicTrack ? 'radio' : 'musical-notes-outline'}
            size={20}
            color={activeMusicTrack ? '#FFFFFF' : theme.primary}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text rawTone style={{ color: theme.text, fontSize: 13.5, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
            {activeMusicTrack
              ? activeMusicTrack.title
              : lang === 'fa'
              ? 'موسیقی آنلاین مطالعه و آهنگ‌های دلخواه 🎧'
              : 'Online Study Music & Custom Tracks 🎧'}
          </Text>
          <Text rawTone style={{ color: activeMusicTrack ? theme.primary : theme.textMuted, fontSize: 11.5, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
            {activeMusicTrack
              ? lang === 'fa'
                ? 'در حال پخش • لمس کن برای تغییر ایستگاه یا توقف'
                : 'Now playing • Tap to change station or stop'
              : lang === 'fa'
              ? 'لیست رایگان Lo-Fi، پیانو، امبینت (SomaFM & Radio Browser) + افزودن MP3'
              : 'Free Lo-Fi, Piano, Ambient streams + upload your own MP3'}
          </Text>
        </View>
        {activeMusicTrack ? (
          <TouchableOpacity
            onPress={() => {
              stopStudyTrack();
              setActiveMusicTrack(null);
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
        ) : (
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.textMuted} />
        )}
      </TouchableOpacity>

      {/* Focus Discipline & Audio Cue Tools */}
      <View style={[styles.toolsGrid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <TouchableOpacity
          onPress={incrementDistraction}
          style={[styles.toolBox, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Text style={[styles.toolValue, { color: theme.warning }]}>
            {localizeDigits(pomodoro.distractionsCount, lang)}
          </Text>
          <Text style={[styles.toolLabel, { color: theme.textMuted }]}>
            {strings.pomodoro.distractionCount}
          </Text>
          <Text style={[styles.toolAction, { color: theme.primary }]}>
            {strings.pomodoro.logDistraction}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() =>
            updatePomodoroSettings({
              ...state.pomodoroSettings,
              soundCueEnabled: !state.pomodoroSettings.soundCueEnabled,
            })
          }
          style={[styles.toolBox, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons
            name={state.pomodoroSettings.soundCueEnabled ? 'volume-high' : 'volume-mute'}
            size={24}
            color={state.pomodoroSettings.soundCueEnabled ? theme.success : theme.textMuted}
          />
          <Text style={[styles.toolLabel, { color: theme.textSecondary, marginTop: 6 }]}>
            {strings.pomodoro.soundCue}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
            {state.pomodoroSettings.soundCueEnabled ? 'ON' : 'OFF'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Context-aware Smart Break & Study Tip */}
      <View style={[styles.tipCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
        <View style={[styles.tipHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="sparkles" size={17} color={phaseColor} />
          <Text style={[styles.tipTitle, { color: phaseColor }]}>{strings.pomodoro.focusTipTitle}</Text>
        </View>
        <Text style={[styles.tipBody, { color: theme.textSecondary, textAlign: isRTL ? 'right' : 'left' }]}>
          {getSmartBreakTip(tipPhase, lang)}
        </Text>
      </View>
    </View>
  );

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: 'transparent' }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Screen Header with Help Guide */}
      <View style={[styles.screenHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={[styles.titleCluster, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="timer-outline" size={22} color={theme.primary} />
          <Text style={[styles.screenTitle, { color: theme.text }]}>
            {lang === 'fa' ? 'پومودوروی تمرکز' : 'Focus Pomodoro'}
          </Text>
        </View>
        <SectionHelpButton
          titleFa="راهنمای تایمر پومودورو و تمرکز عمیق"
          titleEn="Pomodoro Timer Guide"
          tipsFa={[
            'پومودورو یعنی ۲۵ دقیقه تمرکز خالص بدون گوشی + ۵ دقیقه استراحت کوتاه برای بازیابی ذهن.',
            'می‌توانی تایمر را مستقیم به یکی از تسک‌های پلنرت متصل کنی یا با «حالت Zen» کل صفحه را خلوت کنی.',
            'بر اساس حال امروزت، فاکس بهترین ریتم مطالعه (۱۵/۳، ۲۵/۵ یا ۵۰/۱۰) را بهت پیشنهاد می‌دهد.',
          ]}
          tipsEn={[
            'Work in focused blocks (25/5 or 50/10) with intentional short breaks.',
            'Link any task from Planner or enter distraction-free Full-Screen Zen Mode.',
            'Every completed focus session earns +25 Fox XP toward evolving your Fox!',
          ]}
          theme={theme}
          lang={lang}
          isRTL={isRTL}
        />
      </View>

      {isWide ? (
        <View style={[styles.bentoGrid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={{ flex: 1.05 }}>{timerColumn}</View>
          <View style={{ flex: 0.95 }}>{controlsColumn}</View>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {timerColumn}
          {controlsColumn}
        </View>
      )}

      {/* Full-Screen Zen Mode Modal */}
      <Modal visible={zenMode} animationType="fade" onRequestClose={() => setZenMode(false)}>
        <View style={[styles.zenRoot, { backgroundColor: theme.bg }]}>
          <TouchableOpacity
            onPress={() => setZenMode(false)}
            style={[styles.zenCloseBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
          >
            <Ionicons name="contract-outline" size={18} color={theme.text} />
            <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '800' }}>
              {lang === 'fa' ? 'خروج از حالت Zen' : 'Exit Zen Mode'}
            </Text>
          </TouchableOpacity>

          <Text style={{ color: phaseColor, fontSize: 13, fontWeight: '900', letterSpacing: 0.6 }}>
            {pomodoro.phase === 'focus'
              ? strings.pomodoro.focus
              : pomodoro.phase === 'shortBreak'
              ? strings.pomodoro.shortBreak
              : strings.pomodoro.longBreak}
          </Text>

          {linkedTask ? (
            <Text style={{ color: theme.textSecondary, fontSize: 16, fontWeight: '800', marginTop: 6, textAlign: 'center', maxWidth: 420 }}>
              {linkedTask.title}
            </Text>
          ) : null}

          <View style={[styles.ringContainer, { width: ZEN_RING_SIZE, height: ZEN_RING_SIZE, marginVertical: 28 }]}>
            <Svg width={ZEN_RING_SIZE} height={ZEN_RING_SIZE} style={styles.svgRing}>
              <Circle
                cx={ZEN_RING_SIZE / 2}
                cy={ZEN_RING_SIZE / 2}
                r={ZEN_RADIUS}
                stroke={theme.surfaceMuted}
                strokeWidth={ZEN_STROKE}
                fill="none"
              />
              <Circle
                cx={ZEN_RING_SIZE / 2}
                cy={ZEN_RING_SIZE / 2}
                r={ZEN_RADIUS}
                stroke={phaseColor}
                strokeWidth={ZEN_STROKE}
                fill="none"
                strokeDasharray={`${ZEN_CIRCUMFERENCE} ${ZEN_CIRCUMFERENCE}`}
                strokeDashoffset={zenDashoffset}
                strokeLinecap="round"
                transform={`rotate(-90 ${ZEN_RING_SIZE / 2} ${ZEN_RING_SIZE / 2})`}
              />
            </Svg>
            <View style={styles.ringCenter}>
              <FoxMascot
                mood={pomodoro.phase === 'focus' ? 'focus' : 'rest'}
                size={84}
                theme={theme}
                level={foxRank.tier}
                animated={pomodoro.isRunning}
              />
              <Text style={[styles.zenDigits, { color: theme.text }]}>{formattedTime}</Text>
            </View>
          </View>

          <View style={[styles.controlsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <TouchableOpacity
              onPress={resetPomodoro}
              style={[styles.circleControl, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="refresh" size={22} color={theme.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={togglePomodoroRunning}
              style={[styles.playHeroBtn, { backgroundColor: phaseColor, paddingHorizontal: 42 }]}
            >
              <Ionicons name={pomodoro.isRunning ? 'pause' : 'play'} size={24} color="#FFFFFF" />
              <Text style={styles.playHeroText}>
                {pomodoro.isRunning ? strings.pomodoro.pause : strings.pomodoro.start}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => completeCurrentPhase(false)}
              style={[styles.circleControl, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="play-skip-forward" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Task Picker Modal */}
      <Modal visible={taskModalOpen} transparent animationType="fade" onRequestClose={() => setTaskModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border, maxWidth: modalMaxWidth }]}>
            <View style={[styles.modalHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>{strings.pomodoro.chooseTask}</Text>
              <TouchableOpacity onPress={() => setTaskModalOpen(false)}>
                <Ionicons name="close" size={24} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              <TouchableOpacity
                onPress={() => {
                  selectPomodoroLink(undefined, state.subjects[0]?.id);
                  setTaskModalOpen(false);
                }}
                style={[styles.pickItem, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
              >
                <Text style={{ color: theme.text, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' }}>
                  {strings.pomodoro.noTaskLinked}
                </Text>
              </TouchableOpacity>
              {pendingTasks.map((t) => {
                const sub = state.subjects.find((s) => s.id === t.subjectId);
                return (
                  <TouchableOpacity
                    key={t.id}
                    onPress={() => {
                      selectPomodoroLink(t.id, t.subjectId);
                      setTaskModalOpen(false);
                    }}
                    style={[
                      styles.pickItem,
                      {
                        borderColor: pomodoro.linkedTaskId === t.id ? theme.primary : theme.border,
                        backgroundColor: theme.surfaceElevated,
                      },
                    ]}
                  >
                    <Text style={{ color: sub?.color ?? theme.primary, fontSize: 11, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' }}>
                      {lang === 'fa' ? sub?.nameFa : sub?.nameEn}
                    </Text>
                    <Text style={{ color: theme.text, fontWeight: '700', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                      {t.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Custom Timer Modal */}
      <Modal visible={customModalOpen} transparent animationType="fade" onRequestClose={() => setCustomModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border, maxWidth: modalMaxWidth }]}>
            <View style={[styles.modalHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>{strings.pomodoro.customModalTitle}</Text>
              <TouchableOpacity onPress={() => setCustomModalOpen(false)}>
                <Ionicons name="close" size={24} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
            {[
              [strings.pomodoro.focusMins, focusMinsStr, setFocusMinsStr],
              [strings.pomodoro.shortMins, shortMinsStr, setShortMinsStr],
              [strings.pomodoro.longMins, longMinsStr, setLongMinsStr],
              [strings.pomodoro.rounds, roundsStr, setRoundsStr],
            ].map(([label, val, setter]) => (
              <View key={label as string} style={{ marginBottom: 10 }}>
                <Text style={{ color: theme.textSecondary, fontSize: 12, marginBottom: 4, textAlign: isRTL ? 'right' : 'left' }}>
                  {label as string}
                </Text>
                <TextInput
                  value={val as string}
                  onChangeText={setter as (v: string) => void}
                  keyboardType="numeric"
                  style={[
                    styles.numInput,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border, color: theme.text },
                  ]}
                />
              </View>
            ))}
            <TouchableOpacity onPress={handleSaveCustom} style={[styles.saveCustomBtn, { backgroundColor: theme.primary }]}>
              <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{strings.planner.save}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <StudyMusicModal
        visible={musicModalOpen}
        activeTrack={activeMusicTrack}
        onActiveTrackChange={setActiveMusicTrack}
        onStopAmbient={() => setAmbientId('none')}
        onClose={() => setMusicModalOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { padding: 18, paddingBottom: 110 },
  screenHeader: { alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  titleCluster: { alignItems: 'center', gap: 8 },
  screenTitle: { fontSize: 20, fontWeight: '900' },
  bentoGrid: { gap: 16, alignItems: 'flex-start' },
  desktopCard: { borderRadius: 26, borderWidth: 1, padding: 20 },
  phaseBar: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 5,
    gap: 4,
  },
  phaseTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 15,
    alignItems: 'center',
  },
  phaseTabText: { fontSize: 12, fontWeight: '800' },
  smartMoodCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  smartMoodTop: { alignItems: 'center', gap: 10 },
  applyMoodBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 13,
  },
  linkCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
    gap: 10,
  },
  linkDot: { width: 10, height: 10, borderRadius: 5 },
  linkLabel: { fontSize: 11, fontWeight: '600' },
  linkTaskTitle: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  chooseText: { fontSize: 12, fontWeight: '800' },
  ringSection: { alignItems: 'center', marginVertical: 20 },
  ringContainer: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  svgRing: { position: 'absolute', top: 0, left: 0 },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  timerDigits: { fontSize: 40, fontWeight: '900', letterSpacing: 1, marginTop: 2 },
  zenDigits: { fontSize: 52, fontWeight: '900', letterSpacing: 1.5, marginTop: 6 },
  roundMeta: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  roundDots: { flexDirection: 'row', gap: 8, marginTop: 12 },
  roundDot: { width: 10, height: 10, borderRadius: 5 },
  controlsRow: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  circleControl: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 32,
    paddingVertical: 15,
    borderRadius: 28,
  },
  playHeroText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  subActionRow: {
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  completeEarlyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  completeEarlyText: { fontSize: 12, fontWeight: '800' },
  panelCard: { borderRadius: 20, borderWidth: 1, padding: 14 },
  sectionTitle: { fontSize: 13, fontWeight: '800', marginBottom: 10 },
  presetRow: { flexWrap: 'wrap', gap: 8 },
  presetChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  toolsGrid: { gap: 10 },
  toolBox: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolValue: { fontSize: 22, fontWeight: '900' },
  toolLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  toolAction: { fontSize: 12, fontWeight: '800', marginTop: 4 },
  tipCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  tipHeader: { alignItems: 'center', gap: 6, marginBottom: 6 },
  tipTitle: { fontSize: 13, fontWeight: '800' },
  tipBody: { fontSize: 13, lineHeight: 21 },
  zenRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  zenCloseBtn: {
    position: 'absolute',
    top: 28,
    right: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: { width: '100%', borderRadius: 22, borderWidth: 1, padding: 18 },
  modalHeader: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  pickItem: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 },
  numInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
    fontWeight: '700',
  },
  saveCustomBtn: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
});
