import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './FoxText';
import { Ionicons } from '@expo/vector-icons';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { localizeDigits } from '../i18n/translations';
import { useFoxStore } from '../store/FoxStoreContext';
import { THEME_PRESETS } from '../theme/tokens';
import type { ThemePresetId } from '../types/planner';
import { FoxMascot, type FoxMood } from './FoxMascot';

type CoachPosition = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-center' | 'bottom-center';

interface LiveTourStep {
  tab: 'planner' | 'pomodoro' | 'notes' | 'progress' | 'wellness';
  plannerSection?: 'tasks' | 'calendar' | 'reminders';
  wellnessSection?: 'guides' | 'habits' | 'breathing';
  mood: FoxMood;
  /** Distinct accent color per step so the cloud bubble pops visually from the app UI */
  accent: string;
  /** Strategic viewport position so underlying elements remain clearly visible */
  position: CoachPosition;
  /** Custom cloud bubble width on desktop matching each step's text length */
  desktopWidth: number;
  badgeFa: string;
  badgeEn: string;
  speechFa: string;
  speechEn: string;
}

const TOUR_STEPS: LiveTourStep[] = [
  {
    tab: 'planner',
    plannerSection: 'tasks',
    mood: 'celebrate',
    accent: '#F59E0B',
    position: 'bottom-left',
    desktopWidth: 420,
    badgeFa: 'درود! من پنی هستم (۱ از ۸)',
    badgeEn: "Greetings! I'm Pni (1/8)",
    speechFa:
      'درود! من پنی (Pni) هستم، روباه همراه مطالعه‌ت. الان تو بخش «برنامه‌ها» هستیم — با کادر افزودن سریع یا «برنامه جدید» کارهات رو بنویس و روی خط زمان روزانه ببین!',
    speechEn:
      'Greetings! I am Pni, your Fox study companion. In Tasks, add goals with Quick Add or view your day on the Visual Timeline!',
  },
  {
    tab: 'planner',
    plannerSection: 'calendar',
    mood: 'study',
    accent: '#0EA5E9',
    position: 'bottom-right',
    desktopWidth: 380,
    badgeFa: 'تقویم شمسی و مناسبت‌ها (۲ از ۸)',
    badgeEn: 'Jalali Calendar & Occasions (2/8)',
    speechFa:
      'اینجا تقویم کامل شمسیه! مناسبت‌های مهم و روزهای امتحان و تحویل پروژه‌ت رو روش علامت بزن تا هیچ ددلاینی از دستت درنره.',
    speechEn:
      'Your full Persian calendar! Pin exams, project deadlines, and see important occasions at a glance.',
  },
  {
    tab: 'planner',
    plannerSection: 'reminders',
    mood: 'focus',
    accent: '#8B5CF6',
    position: 'bottom-left',
    desktopWidth: 390,
    badgeFa: 'یادآورهای ساعتی (۳ از ۸)',
    badgeEn: 'Smart Reminders (3/8)',
    speechFa:
      'برای کارهای سر ساعت، اینجا اعلان دقیق بساز و لحن پیام منو (روباهی، انگیزشی یا آرام) انتخاب کن تا با صدای دلخواهت خبرت کنم!',
    speechEn:
      'Schedule exact timed reminders and pick my alert personality (playful, energizing, or calm)!',
  },
  {
    tab: 'pomodoro',
    mood: 'focus',
    accent: '#EC4899',
    position: 'bottom-right',
    desktopWidth: 410,
    badgeFa: 'پومودورو، صدای محیطی و حالت Zen (۴ از ۸)',
    badgeEn: 'Pomodoro, Ambience & Zen Mode (4/8)',
    speechFa:
      'تایمر پومودورو ۲۵ دقیقه تمرکز خالص + ۵ دقیقه استراحته. می‌تونی صدای باران یا نویز قهوه‌ای بذاری و با «حالت Zen» صفحه رو کاملاً خلوت کنی!',
    speechEn:
      'Focus in 25/5 or 50/10 blocks with procedural rain/brown noise and distraction-free Full-Screen Zen Mode!',
  },
  {
    tab: 'notes',
    mood: 'study',
    accent: '#10B981',
    position: 'bottom-left',
    desktopWidth: 400,
    badgeFa: 'دفتر جزوه + فلش‌کارت خودکار (۵ از ۸)',
    badgeEn: 'Rich Notes + Auto Flashcards (5/8)',
    speechFa:
      'اینجا جزوه، عکس کتاب و PDF نگه دار — هر نکته کلیدی یا متنی بنویسی، دکمه «فلش‌کارت» خودکار برات کارت مرور امتحان می‌سازه!',
    speechEn:
      'Keep rich notes, photos & PDFs — tap Flashcards anytime to auto-turn your notes into Active Recall cards!',
  },
  {
    tab: 'progress',
    mood: 'celebrate',
    accent: '#F97316',
    position: 'top-left',
    desktopWidth: 410,
    badgeFa: 'آمار شب/روز، ۸ سطح تکامل و XP (۶ از ۸)',
    badgeEn: 'Day/Night Analytics & 8 Fox Tiers (6/8)',
    speechFa:
      'اینجا می‌بینی شب‌ها بیشتر می‌خونی یا روزها، ساعت طلاییت چیه، و با امتیازهای XP منو در ۸ سطح تکامل میدی و ۱۴ نشان باز می‌کنی!',
    speechEn:
      'Discover your Golden Focus Hour, Day vs Night chronotype, evolve me across 8 tiers, and unlock 14 badges!',
  },
  {
    tab: 'wellness',
    wellnessSection: 'guides',
    mood: 'rest',
    accent: '#14B8A6',
    position: 'bottom-left',
    desktopWidth: 380,
    badgeFa: 'آکادمی مطالعه و تنفس ۴-۴-۴-۴ (۷ از ۸)',
    badgeEn: 'Study Academy & Breathing (7/8)',
    speechFa:
      'تکنیک‌های علمی مطالعه، چک‌لیست سلامت چشم و بدن، و تمرین تنفس ۴-۴-۴-۴ برای آرام‌سازی سریع استرس امتحان اینجاست.',
    speechEn:
      'Science-backed study protocols, daily health habits, and 4-4-4-4 box breathing to melt away stress.',
  },
  {
    tab: 'planner',
    plannerSection: 'tasks',
    mood: 'celebrate',
    accent: '#6366F1',
    position: 'bottom-center',
    desktopWidth: 450,
    badgeFa: 'انتخاب تم سریع و شروع! (۸ از ۸)',
    badgeEn: 'Pick a Theme & Go! (8/8)',
    speechFa:
      'همه‌چیز آماده‌ست! همین الان می‌تونی تم دلخواهت رو انتخاب کنی و هر وقت خواستی با Ctrl+K یا منوی تنظیمات همه‌چیز رو شخصی‌سازی کنی.',
    speechEn:
      'You are all set! Pick your favorite theme below and use Ctrl+K or Settings anytime to customize fonts & sounds.',
  },
];

/**
 * Clash-of-Clans inspired Floating Cloud Coach:
 * High-contrast puffy speech cloud that hops to non-blocking viewport corners on each step,
 * with distinct per-step colors and widths so it feels alive and never blends into app menus.
 */
export function OnboardingModal() {
  const {
    state,
    theme,
    isRTL,
    setActiveTab,
    setPlannerSection,
    setWellnessSection,
    completeOnboarding,
    setThemePreset,
    setLanguage,
  } = useFoxStore();

  const { isWide } = useResponsiveLayout();
  const [stepIdx, setStepIdx] = useState(0);

  const floatAnim = useRef(new Animated.Value(0)).current;
  const popScale = useRef(new Animated.Value(0.92)).current;
  const popOpacity = useRef(new Animated.Value(0)).current;

  const isActive = !state.hasCompletedOnboarding;
  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];

  useEffect(() => {
    if (!isActive) return;
    setActiveTab(step.tab);
    if (step.plannerSection) setPlannerSection(step.plannerSection);
    if (step.wellnessSection) setWellnessSection(step.wellnessSection);

    // Pop-in spring every time the cloud hops to a new spot
    popScale.setValue(0.88);
    popOpacity.setValue(0.2);
    Animated.parallel([
      Animated.spring(popScale, {
        toValue: 1,
        friction: 6,
        tension: 65,
        useNativeDriver: true,
      }),
      Animated.timing(popOpacity, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start();
  }, [
    isActive,
    popOpacity,
    popScale,
    setActiveTab,
    setPlannerSection,
    setWellnessSection,
    step.plannerSection,
    step.tab,
    step.wellnessSection,
    stepIdx,
  ]);

  useEffect(() => {
    if (!isActive) return;
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -7, duration: 750, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 750, useNativeDriver: true }),
      ])
    );
    bobLoop.start();
    return () => bobLoop.stop();
  }, [floatAnim, isActive]);

  if (!isActive) return null;

  const lang = state.language;
  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const quickThemeIds: ThemePresetId[] = ['midnightSage', 'warmPaper', 'forestFox', 'sakuraBlossom'];

  // Contrasting cloud surface so it NEVER looks like a regular app menu card!
  const isDarkTheme = theme.mode === 'dark';
  const cloudBg = isDarkTheme ? '#FFFBF2' : '#162033';
  const cloudText = isDarkTheme ? '#1E293B' : '#F8FAFC';
  const cloudSubText = isDarkTheme ? '#475569' : '#CBD5E1';
  const cloudInnerBg = isDarkTheme ? '#FFF4DC' : '#1E2D45';

  const handleFinish = () => {
    setStepIdx(0);
    completeOnboarding();
  };

  // Compute non-blocking position container styles on desktop; smart bottom/top on mobile
  const getPositionStyle = () => {
    if (!isWide) {
      return step.position.startsWith('top')
        ? { justifyContent: 'flex-start' as const, alignItems: 'center' as const, paddingTop: 68 }
        : { justifyContent: 'flex-end' as const, alignItems: 'center' as const, paddingBottom: 80 };
    }
    switch (step.position) {
      case 'top-left':
        return { justifyContent: 'flex-start' as const, alignItems: 'flex-start' as const, paddingTop: 22, paddingLeft: 24 };
      case 'top-center':
        return { justifyContent: 'flex-start' as const, alignItems: 'center' as const, paddingTop: 22 };
      case 'bottom-right':
        return {
          justifyContent: 'flex-end' as const,
          alignItems: 'flex-end' as const,
          paddingBottom: 24,
          paddingRight: isRTL ? 286 : 24,
        };
      case 'bottom-center':
        return { justifyContent: 'flex-end' as const, alignItems: 'center' as const, paddingBottom: 24 };
      case 'bottom-left':
      default:
        return {
          justifyContent: 'flex-end' as const,
          alignItems: 'flex-start' as const,
          paddingBottom: 24,
          paddingLeft: 24,
        };
    }
  };

  return (
    <View style={[styles.overlayLayer, getPositionStyle()]} pointerEvents="box-none">
      <Animated.View
        style={[
          styles.cloudOuterWrap,
          {
            maxWidth: isWide ? step.desktopWidth : 440,
            opacity: popOpacity,
            transform: [{ scale: popScale }],
          },
        ]}
      >
        {/* Decorative Puffy Cloud Bumps on Top */}
        <View style={styles.cloudPuffsRow} pointerEvents="none">
          <View style={[styles.cloudPuffSm, { backgroundColor: cloudBg, borderColor: step.accent }]} />
          <View style={[styles.cloudPuffLg, { backgroundColor: cloudBg, borderColor: step.accent }]} />
          <View style={[styles.cloudPuffMd, { backgroundColor: cloudBg, borderColor: step.accent }]} />
        </View>

        {/* Main Cloud Speech Body */}
        <View
          style={[
            styles.cloudBody,
            {
              backgroundColor: cloudBg,
              borderColor: step.accent,
            },
          ]}
        >
          {/* Top Accent Pill & Controls */}
          <View style={[styles.coachMetaRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={[styles.stepBadge, { backgroundColor: step.accent }]}>
              <Ionicons name="sparkles" size={12} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>
                {lang === 'fa' ? step.badgeFa : step.badgeEn}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity onPress={() => setLanguage(lang === 'fa' ? 'en' : 'fa')}>
                <Text style={{ color: step.accent, fontSize: 11.5, fontWeight: '900' }}>
                  {lang === 'fa' ? 'EN' : 'FA'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleFinish}>
                <Text style={{ color: cloudSubText, fontSize: 11.5, fontWeight: '800' }}>
                  {lang === 'fa' ? 'بستن' : 'Skip'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Animated Fox Guide + Cloud Speech Text */}
          <View style={[styles.bubbleStage, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Animated.View style={{ transform: [{ translateY: floatAnim }] }}>
              <FoxMascot mood={step.mood} size={66} theme={theme} level={isLast ? 5 : 2} />
            </Animated.View>

            <View style={[styles.speechInner, { backgroundColor: cloudInnerBg }]}>
              <Text style={[styles.speechText, { color: cloudText, textAlign: isRTL ? 'right' : 'left' }]}>
                {lang === 'fa' ? step.speechFa : step.speechEn}
              </Text>
            </View>
          </View>

          {/* Quick Theme Switcher on Final Step */}
          {isLast ? (
            <View style={[styles.quickThemesRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {quickThemeIds.map((tid) => {
                const preset = THEME_PRESETS[tid];
                const active = state.theme === tid;
                return (
                  <TouchableOpacity
                    key={tid}
                    onPress={() => setThemePreset(tid)}
                    style={[
                      styles.themeDotBtn,
                      {
                        backgroundColor: preset.bg,
                        borderColor: active ? step.accent : 'rgba(148,163,184,0.4)',
                        borderWidth: active ? 2.5 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.themeDotCore, { backgroundColor: preset.previewDot }]} />
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          {/* Footer Navigation */}
          <View style={[styles.footerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {stepIdx > 0 ? (
              <TouchableOpacity
                onPress={() => setStepIdx((i) => Math.max(0, i - 1))}
                style={[styles.prevBtn, { borderColor: `${step.accent}66` }]}
              >
                <Text style={{ color: cloudText, fontSize: 12, fontWeight: '800' }}>
                  {lang === 'fa' ? 'قبلی' : 'Back'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 8 }} />
            )}

            <View style={styles.dotsRow}>
              {TOUR_STEPS.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    {
                      width: idx === stepIdx ? 16 : 6,
                      backgroundColor: idx === stepIdx ? step.accent : `${step.accent}44`,
                    },
                  ]}
                />
              ))}
            </View>

            <TouchableOpacity
              onPress={() => (isLast ? handleFinish() : setStepIdx((i) => i + 1))}
              style={[styles.nextBtn, { backgroundColor: step.accent, maxWidth: "100%", flexShrink: 1 }]}
            >
              <Text numberOfLines={1} ellipsizeMode="tail" style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "900", flexShrink: 1 }}>
                {isLast
                  ? lang === 'fa'
                    ? 'شروع کنیم!'
                    : 'Let’s Go!'
                  : lang === 'fa'
                  ? `بعدی (${localizeDigits(stepIdx + 1, 'fa')}/${localizeDigits(TOUR_STEPS.length, 'fa')})`
                  : `Next (${stepIdx + 1}/${TOUR_STEPS.length})`}
              </Text>
              <Ionicons name={isLast ? 'checkmark' : isRTL ? 'arrow-back' : 'arrow-forward'} size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    paddingHorizontal: 14,
  },
  cloudOuterWrap: {
    width: '100%',
    position: 'relative',
    paddingTop: 14,
  },
  cloudPuffsRow: {
    position: 'absolute',
    top: 2,
    left: 28,
    right: 28,
    flexDirection: 'row',
    justifyContent: 'space-around',
    zIndex: 0,
  },
  cloudPuffSm: {
    width: 34,
    height: 24,
    borderRadius: 17,
    borderWidth: 2,
  },
  cloudPuffLg: {
    width: 58,
    height: 30,
    borderRadius: 22,
    borderWidth: 2,
    marginTop: -4,
  },
  cloudPuffMd: {
    width: 42,
    height: 26,
    borderRadius: 18,
    borderWidth: 2,
  },
  cloudBody: {
    borderRadius: 34,
    borderWidth: 2.5,
    padding: 15,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 10,
    zIndex: 2,
  },
  coachMetaRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
  },
  bubbleStage: {
    alignItems: 'center',
    gap: 10,
  },
  speechInner: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  speechText: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  quickThemesRow: {
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  themeDotBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeDotCore: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  footerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  prevBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
  },
});
