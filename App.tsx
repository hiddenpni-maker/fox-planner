import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Animated, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './src/components/FoxText';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CommandPaletteModal } from './src/components/CommandPaletteModal';
import { DailyMoodPrompt } from './src/components/DailyMoodPrompt';
import { FoxCelebrationToast } from './src/components/FoxCelebrationToast';
import { FoxLoader } from './src/components/FoxLoader';
import { FoxMascot } from './src/components/FoxMascot';
import { FoxSplashIntro } from './src/components/FoxSplashIntro';
import { LockScreen } from './src/components/LockScreen';
import { OnboardingModal } from './src/components/OnboardingModal';
import { PniAiModal } from './src/components/PniAiModal';
import { ReminderAlertModal } from './src/components/ReminderAlertModal';
import { SettingsHubModal } from './src/components/SettingsHubModal';
import { ThemeBackdrop } from './src/components/ThemeBackdrop';
import { UpdateModal } from './src/components/UpdateModal';
import { RELEASE_CONFIG } from './src/config/releaseConfig';
import { useResponsiveLayout } from './src/hooks/useResponsiveLayout';
import { localizeDigits } from './src/i18n/translations';
import { NotesScreen } from './src/screens/NotesScreen';
import { PlannerScreen } from './src/screens/PlannerScreen';
import { PomodoroScreen } from './src/screens/PomodoroScreen';
import { ProgressScreen } from './src/screens/ProgressScreen';
import { WellnessScreen } from './src/screens/WellnessScreen';
import { FoxStoreProvider, useFoxStore } from './src/store/FoxStoreContext';
import type { TabKey } from './src/types/planner';
import { getFoxRank } from './src/utils/rewards';
import { checkForGitHubUpdate, type UpdateManifest } from './src/utils/updater';
import { cleanupStaleCachedApks } from './src/utils/apkInstaller';

const TAB_ICONS: Record<TabKey, { active: string; inactive: string }> = {
  planner: { active: 'calendar', inactive: 'calendar-outline' },
  pomodoro: { active: 'timer', inactive: 'timer-outline' },
  notes: { active: 'journal', inactive: 'journal-outline' },
  progress: { active: 'bar-chart', inactive: 'bar-chart-outline' },
  wellness: { active: 'sparkles', inactive: 'sparkles-outline' },
};

function FoxPlannerShell() {
  const {
    hydrated,
    locked,
    activeTab,
    setActiveTab,
    setSettingsMenuOpen,
    state,
    theme,
    strings,
    isRTL,
    pomodoro,
    togglePomodoroRunning,
    celebration,
    dismissCelebration,
  } = useFoxStore();

  const { isWide } = useResponsiveLayout();
  // Skip blocking splash intro on web so desktop users enter their dashboard immediately
  const [showSplash, setShowSplash] = useState(Platform.OS !== 'web');
  const [availableUpdate, setAvailableUpdate] = useState<UpdateManifest | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [pniAiOpen, setPniAiOpen] = useState(false);

  const foxRank = useMemo(() => getFoxRank(state.foxPoints), [state.foxPoints]);

  // Smooth fade & lift transition whenever switching tabs
  const screenFade = useRef(new Animated.Value(1)).current;
  const screenLift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    screenFade.setValue(0.35);
    screenLift.setValue(8);
    Animated.parallel([
      Animated.timing(screenFade, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(screenLift, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [activeTab, screenFade, screenLift]);

  // Global Web Keyboard Shortcuts: Ctrl+K / Cmd+K (Command Palette), 1-5 (Tabs), Space (Pomodoro)
  useEffect(() => {
    if (Platform.OS !== 'web' || !hydrated || locked) return;
    const win = globalThis as unknown as {
      addEventListener?: (t: string, fn: (e: KeyboardEvent) => void) => void;
      removeEventListener?: (t: string, fn: (e: KeyboardEvent) => void) => void;
    };
    if (!win.addEventListener || !win.removeEventListener) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || Boolean(target?.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }
      if (isTyping || commandPaletteOpen) return;

      if (e.key === '1') setActiveTab('planner');
      else if (e.key === '2') setActiveTab('pomodoro');
      else if (e.key === '3') setActiveTab('notes');
      else if (e.key === '4') setActiveTab('progress');
      else if (e.key === '5') setActiveTab('wellness');
      else if (e.key === ' ' && activeTab === 'pomodoro') {
        e.preventDefault();
        togglePomodoroRunning();
      }
    };

    win.addEventListener('keydown', onKeyDown);
    return () => win.removeEventListener?.('keydown', onKeyDown);
  }, [activeTab, commandPaletteOpen, hydrated, locked, setActiveTab, togglePomodoroRunning]);

  useEffect(() => {
    if (!hydrated || locked) return;
    let active = true;
    void cleanupStaleCachedApks(RELEASE_CONFIG.appVersion);
    void checkForGitHubUpdate(RELEASE_CONFIG).then((res) => {
      if (active && res.status === 'update_available') {
        setAvailableUpdate(res.latest);
        setUpdateModalOpen(true);
      }
    });
    return () => {
      active = false;
    };
  }, [hydrated, locked]);

  if (!hydrated) {
    return <FoxLoader theme={theme} lang={state.language} />;
  }

  if (showSplash) {
    return <FoxSplashIntro theme={theme} lang={state.language} onFinish={() => setShowSplash(false)} />;
  }

  if (locked) {
    return <LockScreen />;
  }

  const desktopTabOrder: TabKey[] = ['planner', 'pomodoro', 'notes', 'progress', 'wellness'];
  const mobileTabOrder: TabKey[] = isRTL
    ? ['wellness', 'progress', 'notes', 'pomodoro', 'planner']
    : ['planner', 'pomodoro', 'notes', 'progress', 'wellness'];

  const mins = Math.floor(pomodoro.secondsLeft / 60);
  const secs = pomodoro.secondsLeft % 60;
  const miniTimer = localizeDigits(
    `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    state.language
  );

  const rankSpan = Math.max(1, foxRank.nextAt - foxRank.base);
  const rankPct = Math.min(100, Math.max(6, Math.round(((state.foxPoints - foxRank.base) / rankSpan) * 100)));

  const renderActiveScreen = () => (
    <Animated.View
      style={{
        flex: 1,
        opacity: screenFade,
        transform: [{ translateY: screenLift }],
      }}
    >
      {activeTab === 'planner' ? <PlannerScreen /> : null}
      {activeTab === 'pomodoro' ? <PomodoroScreen /> : null}
      {activeTab === 'notes' ? <NotesScreen /> : null}
      {activeTab === 'progress' ? <ProgressScreen /> : null}
      {activeTab === 'wellness' ? <WellnessScreen /> : null}
    </Animated.View>
  );

  return (
    <SafeAreaView style={[styles.safeRoot, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />

      {isWide ? (
        /* DESKTOP / WIDE WEB SHELL: Persistent Sidebar + Spacious Main Workspace */
        <View
          style={[
            styles.desktopShell,
            {
              backgroundColor: theme.bg,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
        >
          <ThemeBackdrop theme={theme} />

          {/* Persistent Desktop Sidebar */}
          <View
            style={[
              styles.sidebar,
              {
                backgroundColor: theme.tabBarBg,
                borderLeftColor: isRTL ? theme.border : 'transparent',
                borderRightColor: isRTL ? 'transparent' : theme.border,
                borderLeftWidth: isRTL ? 1 : 0,
                borderRightWidth: isRTL ? 0 : 1,
              },
            ]}
          >
            {/* Brand + Fox Evolution Mini Card */}
            <View style={[styles.sidebarBrandCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.sidebarBrandRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <FoxMascot mood={pomodoro.isRunning ? 'focus' : 'study'} size={44} theme={theme} level={foxRank.tier} animated />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sidebarBrandTitle, { color: theme.text, textAlign: isRTL ? 'right' : 'left' }]}>
                    {strings.appName}
                  </Text>
                  <Text style={{ color: foxRank.badgeColor, fontSize: 11.5, fontWeight: '800', textAlign: isRTL ? 'right' : 'left' }}>
                    {state.language === 'fa' ? foxRank.titleFa : foxRank.titleEn}
                  </Text>
                </View>
              </View>

              <View style={styles.sidebarXpRow}>
                <View style={[styles.sidebarXpMeta, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                    {localizeDigits(state.foxPoints, state.language)} XP
                  </Text>
                  <Text style={{ color: theme.primary, fontSize: 10.5, fontWeight: '800' }}>
                    {state.language === 'fa' ? `سطح ${localizeDigits(foxRank.tier, 'fa')}` : `Lvl ${foxRank.tier}`}
                  </Text>
                </View>
                <View style={[styles.sidebarXpTrack, { backgroundColor: theme.surfaceMuted }]}>
                  <View style={[styles.sidebarXpFill, { width: `${rankPct}%`, backgroundColor: theme.primary }]} />
                </View>
              </View>
            </View>

            {/* Quick Command Palette Trigger (Ctrl+K) */}
            <TouchableOpacity
              onPress={() => setCommandPaletteOpen(true)}
              activeOpacity={0.8}
              style={[
                styles.sidebarCmdBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Ionicons name="search-outline" size={15} color={theme.textMuted} />
              <Text style={{ flex: 1, color: theme.textMuted, fontSize: 12, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' }}>
                {state.language === 'fa' ? 'دستور سریع...' : 'Quick jump...'}
              </Text>
              <View style={[styles.kbdHint, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <Text style={{ color: theme.textMuted, fontSize: 10, fontWeight: '800' }}>Ctrl+K</Text>
              </View>
            </TouchableOpacity>

            {/* Primary Navigation Items */}
            <View style={styles.sidebarNavList}>
              {desktopTabOrder.map((tab) => {
                const active = activeTab === tab;
                const icons = TAB_ICONS[tab];
                return (
                  <TouchableOpacity
                    key={tab}
                    onPress={() => setActiveTab(tab)}
                    activeOpacity={0.8}
                    style={[
                      styles.sidebarNavItem,
                      {
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                        backgroundColor: active ? theme.primarySoft : 'transparent',
                        borderColor: active ? `${theme.primary}50` : 'transparent',
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.sidebarIconBox,
                        { backgroundColor: active ? theme.primary : theme.surfaceElevated },
                      ]}
                    >
                      <Ionicons
                        name={(active ? icons.active : icons.inactive) as never}
                        size={18}
                        color={active ? '#FFFFFF' : theme.textMuted}
                      />
                    </View>
                    <Text
                      style={[
                        styles.sidebarNavLabel,
                        {
                          color: active ? theme.text : theme.textSecondary,
                          fontWeight: active ? '900' : '700',
                          textAlign: isRTL ? 'right' : 'left',
                        },
                      ]}
                    >
                      {strings.tabs[tab]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={{ flex: 1 }} />

            {/* Live Pomodoro Mini-Widget inside Sidebar */}
            <TouchableOpacity
              onPress={() => setActiveTab('pomodoro')}
              activeOpacity={0.85}
              style={[
                styles.sidebarPomoWidget,
                {
                  backgroundColor: pomodoro.isRunning ? theme.primarySoft : theme.surface,
                  borderColor: pomodoro.isRunning ? theme.primary : theme.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' }}>
                  {pomodoro.isRunning
                    ? state.language === 'fa'
                      ? 'تمرکز در حال اجرا'
                      : 'Focus Running'
                    : state.language === 'fa'
                    ? 'تایمر آماده'
                    : 'Timer Ready'}
                </Text>
                <Text style={{ color: theme.text, fontSize: 18, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                  {miniTimer}
                </Text>
              </View>
              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation();
                  togglePomodoroRunning();
                }}
                style={[styles.sidebarPomoBtn, { backgroundColor: theme.primary }]}
              >
                <Ionicons name={pomodoro.isRunning ? 'pause' : 'play'} size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </TouchableOpacity>

            {/* Pni AI Assistant Trigger */}
            <TouchableOpacity
              onPress={() => setPniAiOpen(true)}
              activeOpacity={0.85}
              style={[
                styles.sidebarAiBtn,
                {
                  backgroundColor: theme.accentSoft,
                  borderColor: `${theme.accent}66`,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Ionicons name="sparkles" size={16} color={theme.accent} />
              <Text style={{ flex: 1, color: theme.text, fontSize: 12.5, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                {state.language === 'fa' ? 'چت با پنی هوشمند (AI)' : 'Ask Pni AI'}
              </Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={theme.accent} />
            </TouchableOpacity>

            {/* Bottom Settings Trigger */}
            <TouchableOpacity
              onPress={() => setSettingsMenuOpen(true)}
              activeOpacity={0.8}
              style={[
                styles.sidebarSettingsBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Ionicons name="settings-outline" size={18} color={theme.primary} />
              <Text style={{ flex: 1, color: theme.text, fontSize: 13, fontWeight: '800', textAlign: isRTL ? 'right' : 'left' }}>
                {state.language === 'fa' ? 'تنظیمات و تم‌ها' : 'Settings & Themes'}
              </Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Spacious Main Content Canvas */}
          <View style={styles.desktopMainArea}>
            <View style={styles.desktopMainInner}>{renderActiveScreen()}</View>
          </View>
        </View>
      ) : (
        /* MOBILE SHELL: Compact Header + Bottom Navigation Bar */
        <View style={[styles.appFrame, { backgroundColor: theme.bg }]}>
          <ThemeBackdrop theme={theme} />

          <View
            style={[
              styles.topBar,
              {
                backgroundColor: theme.tabBarBg,
                borderBottomColor: theme.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <View style={[styles.topLeftGroup, { flexDirection: isRTL ? 'row-reverse' : 'row', flex: 1, minWidth: 0 }]}>
              <View style={[styles.brandCluster, { flexDirection: isRTL ? 'row-reverse' : 'row', flexShrink: 1, minWidth: 0 }]}>
                <FoxMascot mood="study" size={28} theme={theme} level={foxRank.tier} />
                <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.brandTitle, { color: theme.text, flexShrink: 1 }]}>{strings.appName}</Text>
              </View>

              {pomodoro.isRunning && activeTab !== 'pomodoro' ? (
                <TouchableOpacity
                  onPress={() => setActiveTab('pomodoro')}
                  style={[styles.livePill, { backgroundColor: theme.primarySoft }]}
                >
                  <Ionicons name="timer" size={13} color={theme.primary} />
                  <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>{miniTimer}</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <TouchableOpacity
                onPress={() => setPniAiOpen(true)}
                activeOpacity={0.8}
                style={[
                  styles.mobileAiBtn,
                  { backgroundColor: theme.accentSoft, borderColor: `${theme.accent}66` },
                ]}
              >
                <Ionicons name="sparkles" size={16} color={theme.accent} />
                <Text style={{ color: theme.accent, fontSize: 11.5, fontWeight: '900' }}>AI</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setSettingsMenuOpen(true)}
                activeOpacity={0.8}
                style={[
                  styles.cornerMenuBtn,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Ionicons name="menu" size={18} color={theme.text} />
                <Ionicons name="settings-outline" size={16} color={theme.primary} />
              </TouchableOpacity>
            </View>
          </View>

          {renderActiveScreen()}

          <SafeAreaView edges={['bottom']} style={styles.floatingDockOuter}>
            <View
              style={[
                styles.bottomBar,
                {
                  backgroundColor: theme.tabBarBg,
                  borderColor: theme.border,
                },
              ]}
            >
              {mobileTabOrder.map((tab) => {
                const active = activeTab === tab;
                const icons = TAB_ICONS[tab];
                return (
                  <TouchableOpacity
                    key={tab}
                    onPress={() => setActiveTab(tab)}
                    style={styles.tabBtn}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.tabIconWrap,
                        active ? { backgroundColor: theme.primarySoft } : null,
                      ]}
                    >
                      <Ionicons
                        name={(active ? icons.active : icons.inactive) as never}
                        size={20}
                        color={active ? theme.primary : theme.textMuted}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                      style={[
                        styles.tabLabel,
                        { color: active ? theme.primary : theme.textMuted, fontWeight: active ? '800' : '600' },
                      ]}
                    >
                      {strings.tabs[tab]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </SafeAreaView>
        </View>
      )}

      <FoxCelebrationToast
        data={celebration}
        theme={theme}
        lang={state.language}
        isRTL={isRTL}
        onDismiss={dismissCelebration}
      />

      <OnboardingModal />
      <DailyMoodPrompt />
      <ReminderAlertModal />
      <SettingsHubModal />
      <CommandPaletteModal visible={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} />
      <PniAiModal visible={pniAiOpen} onClose={() => setPniAiOpen(false)} />

      <UpdateModal
        visible={updateModalOpen}
        manifest={availableUpdate}
        currentVersion={RELEASE_CONFIG.appVersion}
        onClose={() => setUpdateModalOpen(false)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <FoxStoreProvider>
        <FoxPlannerShell />
      </FoxStoreProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeRoot: { flex: 1, width: '100%' },
  desktopShell: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  sidebar: {
    width: 264,
    paddingHorizontal: 14,
    paddingVertical: 18,
    gap: 14,
  },
  sidebarBrandCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  sidebarBrandRow: {
    alignItems: 'center',
    gap: 10,
  },
  sidebarBrandTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  sidebarXpRow: { gap: 5 },
  sidebarXpMeta: { justifyContent: 'space-between', alignItems: 'center' },
  sidebarXpTrack: { height: 6, borderRadius: 4, overflow: 'hidden' },
  sidebarXpFill: { height: '100%', borderRadius: 4 },
  sidebarCmdBtn: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 13,
    borderWidth: 1,
  },
  kbdHint: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  sidebarNavList: { gap: 6 },
  sidebarNavItem: {
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 15,
    borderWidth: 1,
  },
  sidebarIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarNavLabel: {
    flex: 1,
    fontSize: 13.5,
  },
  sidebarPomoWidget: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    gap: 10,
  },
  sidebarPomoBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarAiBtn: {
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 15,
    borderWidth: 1,
  },
  mobileAiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 13,
    borderWidth: 1,
  },
  sidebarSettingsBtn: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 15,
    borderWidth: 1,
  },
  desktopMainArea: {
    flex: 1,
    alignItems: 'center',
  },
  desktopMainInner: {
    flex: 1,
    width: '100%',
    maxWidth: 1120,
  },
  appFrame: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  topBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topLeftGroup: { alignItems: 'center', gap: 10 },
  brandCluster: { alignItems: 'center', gap: 7 },
  brandTitle: { fontSize: 16, fontWeight: '900' },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 14,
  },
  cornerMenuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 13,
    borderWidth: 1,
  },
  floatingDockOuter: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    paddingTop: 6,
    backgroundColor: 'transparent',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    paddingTop: 7,
    paddingBottom: 7,
    borderRadius: 32,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabIconWrap: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
  },
  tabLabel: { fontSize: 10, maxWidth: '100%' },
});
