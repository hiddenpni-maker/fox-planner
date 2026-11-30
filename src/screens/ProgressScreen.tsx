import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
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
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { formatMinutesLabel, localizeDigits } from '../i18n/translations';
import { useFoxStore } from '../store/FoxStoreContext';
import {
  buildDailySeries,
  buildHourlyDistribution,
  buildSubjectBreakdown,
  buildTimeOfDayProfile,
  buildWeekdayDistribution,
  computeProgressSnapshot,
} from '../utils/analytics';
import { formatDateChip, toDateKey } from '../utils/dateUtils';
import { dateKeyToJalali, JALALI_MONTH_NAMES_FA } from '../utils/jalaliCalendar';
import {
  evaluateBadges,
  FOX_RANK_TIERS,
  getFoxRank,
  STREAK_FREEZE_COST,
} from '../utils/rewards';

type ProgressPanelTab = 'overview' | 'rewards' | 'moods';

export function ProgressScreen() {
  const { state, theme, strings, isRTL, setDailyGoalMinutes, purchaseStreakFreeze } = useFoxStore();
  const { isWide, modalMaxWidth } = useResponsiveLayout();
  const lang = state.language;
  const todayKey = toDateKey();

  const [panelTab, setPanelTab] = useState<ProgressPanelTab>('overview');
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [goalInput, setGoalInput] = useState(String(state.dailyGoalMinutes));

  const snapshot = useMemo(
    () => computeProgressSnapshot(state.sessions, state.tasks, todayKey),
    [state.sessions, state.tasks, todayKey]
  );

  const dailySeries = useMemo(
    () => buildDailySeries(state.sessions, rangeDays, todayKey),
    [state.sessions, rangeDays, todayKey]
  );

  const heatmapSeries = useMemo(
    () => buildDailySeries(state.sessions, 28, todayKey),
    [state.sessions, todayKey]
  );

  const subjectBreakdown = useMemo(
    () => buildSubjectBreakdown(state.sessions, state.subjects),
    [state.sessions, state.subjects]
  );

  const timeOfDay = useMemo(() => buildTimeOfDayProfile(state.sessions), [state.sessions]);
  const hourlySlots = useMemo(() => buildHourlyDistribution(state.sessions), [state.sessions]);
  const weekdayBuckets = useMemo(() => buildWeekdayDistribution(state.sessions), [state.sessions]);
  const maxHourlyMins = Math.max(1, ...hourlySlots.map((h) => h.minutes));
  const peakHourlySlot = useMemo(() => {
    const best = [...hourlySlots].sort((a, b) => b.minutes - a.minutes)[0];
    return best && best.minutes > 0 ? best : null;
  }, [hourlySlots]);
  const maxWeekdayMins = Math.max(1, ...weekdayBuckets.map((d) => d.minutes));
  const peakWeekday = useMemo(() => {
    const best = [...weekdayBuckets].sort((a, b) => b.minutes - a.minutes)[0];
    return best && best.minutes > 0 ? best : null;
  }, [weekdayBuckets]);

  const foxRank = useMemo(() => getFoxRank(state.foxPoints), [state.foxPoints]);
  const badges = useMemo(() => evaluateBadges(state, snapshot), [state, snapshot]);
  const unlockedBadgesCount = badges.filter((b) => b.unlocked).length;

  const goalRatio = Math.min(1, snapshot.todayFocusMinutes / Math.max(1, state.dailyGoalMinutes));
  const ringR = 40;
  const ringC = 2 * Math.PI * ringR;

  const masterAnim = useRef(new Animated.Value(0)).current;
  const xpAnim = useRef(new Animated.Value(0)).current;
  const [animatedPct, setAnimatedPct] = useState(0);

  const barAnimsRef = useRef<Animated.Value[]>(
    Array.from({ length: 14 }, () => new Animated.Value(0))
  ).current;

  useEffect(() => {
    masterAnim.setValue(0);
    xpAnim.setValue(0);
    barAnimsRef.forEach((b) => b.setValue(0));

    const listenerId = masterAnim.addListener(({ value }) => {
      setAnimatedPct(value);
    });

    const rankSpan = Math.max(1, foxRank.nextAt - foxRank.base);
    const rankProgress = Math.min(1, Math.max(0.08, (state.foxPoints - foxRank.base) / rankSpan));

    Animated.parallel([
      Animated.timing(masterAnim, {
        toValue: goalRatio,
        duration: 850,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(xpAnim, {
        toValue: rankProgress,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.stagger(
        55,
        barAnimsRef.slice(0, dailySeries.length).map((anim) =>
          Animated.spring(anim, {
            toValue: 1,
            friction: 7,
            tension: 50,
            useNativeDriver: false,
          })
        )
      ),
    ]).start();

    return () => {
      masterAnim.removeListener(listenerId);
    };
  }, [barAnimsRef, dailySeries.length, foxRank.base, foxRank.nextAt, goalRatio, masterAnim, rangeDays, state.foxPoints, xpAnim]);

  const maxMinutes = Math.max(state.dailyGoalMinutes, ...dailySeries.map((d) => d.focusMinutes), 60);
  const peakMinutes = Math.max(...dailySeries.map((d) => d.focusMinutes), 0);
  const selectedDay = selectedDayIdx !== null ? dailySeries[selectedDayIdx] : null;

  const xpBarWidth = xpAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const moodBarColor = (score: number) => {
    if (score >= 5) return theme.success;
    if (score === 4) return theme.primary;
    if (score === 3) return theme.info;
    if (score === 2) return theme.warning;
    return theme.danger;
  };

  const canBuyFreeze = state.foxPoints >= STREAK_FREEZE_COST;

  return (
    <View style={styles.root}>
      {/* Top Header + Clean 3-Tab Sub-Navigation */}
      <View style={styles.topHeader}>
        <View style={[styles.headerBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.titleCluster, { flex: 1, minWidth: 0, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="bar-chart-outline" size={20} color={theme.primary} />
            <Text numberOfLines={1} style={[styles.pageTitle, { color: theme.text, flexShrink: 1 }]}>
              {isWide ? strings.progress.title : lang === 'fa' ? 'پیشرفت و آمار' : 'Progress'}
            </Text>
          </View>

          <View style={[styles.headerRightGroup, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <TouchableOpacity
              onPress={() => setShareCardOpen(true)}
              style={[
                styles.shareTriggerBtn,
                { backgroundColor: theme.primarySoft, borderColor: theme.primary, flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              <Ionicons name="share-social-outline" size={16} color={theme.primary} />
              {isWide ? (
                <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800' }}>
                  {lang === 'fa' ? 'کارت پیشرفت' : 'Share Card'}
                </Text>
              ) : null}
            </TouchableOpacity>

            <SectionHelpButton
              titleFa="راهنمای پیشرفت و جوایز XP"
              titleEn="Progress & XP Rewards Guide"
              tipsFa={[
                'با تکمیل هر تسک و پومودورو XP می‌گیری و کاراکتر روباهت به سطح‌های بالاتر تکامل پیدا می‌کنه.',
                'در تب «جوایز و تکامل» می‌تونی با ۱۰۰ XP سپر محافظ استمرار بگیری و نشان‌های دستاوردت رو ببینی.',
              ]}
              tipsEn={[
                'Earn XP from tasks & Pomodoros to evolve your Fox character through 4 tiers.',
                'Redeem 100 XP for a Streak Freeze shield and unlock achievement badges.',
              ]}
              theme={theme}
              lang={lang}
              isRTL={isRTL}
            />
          </View>
        </View>

        <View
          style={[
            styles.segmentBar,
            { backgroundColor: theme.surface, borderColor: theme.border, flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {([
            { key: 'overview' as const, icon: 'stats-chart-outline', fa: 'آمار و نمودارها', en: 'Charts & Stats' },
            { key: 'rewards' as const, icon: 'trophy-outline', fa: 'جوایز و تکامل', en: 'XP & Rewards' },
            { key: 'moods' as const, icon: 'pulse-outline', fa: 'روند حس و انرژی', en: 'Mood Journal' },
          ]).map((tab) => {
            const active = panelTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setPanelTab(tab.key)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? theme.primarySoft : 'transparent',
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Ionicons name={tab.icon as never} size={15} color={active ? theme.primary : theme.textMuted} />
                <Text numberOfLines={1} style={{ color: active ? theme.primary : theme.textMuted, fontSize: isWide ? 12 : 11, fontWeight: active ? '900' : '700' }}>
                  {lang === 'fa' ? tab.fa : tab.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {panelTab === 'overview' ? (
          <>
            {/* Top Bento Row on Desktop: Fox Rank + Daily Goal */}
            <View style={[isWide ? styles.bentoRow : null]}>
              <View style={[styles.foxRankCard, isWide ? { flex: 1 } : null, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={[styles.foxRankTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <FoxMascot mood={state.foxPoints >= 50 ? 'celebrate' : 'study'} size={62} theme={theme} level={foxRank.tier} animated />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: foxRank.badgeColor, fontSize: 12.5, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                      {lang === 'fa' ? `${foxRank.titleFa} • سطح ${localizeDigits(foxRank.tier, 'fa')}` : `${foxRank.titleEn} • Tier ${foxRank.tier}`}
                    </Text>
                    <Text style={{ color: theme.text, fontSize: 18, fontWeight: '900', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                      {localizeDigits(state.foxPoints, lang)} {lang === 'fa' ? 'امتیاز روباه (XP)' : 'Fox XP'}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                      {state.foxPoints >= 2000
                        ? lang === 'fa'
                          ? 'بالاترین سطح تکامل روباه!'
                          : 'Max Fox tier reached!'
                        : lang === 'fa'
                        ? `تا سطح بعدی: ${localizeDigits(foxRank.nextAt - state.foxPoints, lang)} امتیاز`
                        : `${foxRank.nextAt - state.foxPoints} XP to next tier`}
                    </Text>
                  </View>
                </View>
                <View style={[styles.xpTrack, { backgroundColor: theme.surfaceMuted }]}>
                  <Animated.View style={[styles.xpFill, { backgroundColor: theme.primary, width: xpBarWidth }]} />
                </View>
              </View>

              <View
                style={[
                  styles.goalCard,
                  isWide ? { flex: 1 } : null,
                  { backgroundColor: theme.surface, borderColor: theme.border, flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={96} height={96}>
                    <Circle cx={48} cy={48} r={ringR} stroke={theme.surfaceMuted} strokeWidth={9} fill="none" />
                    <Circle
                      cx={48}
                      cy={48}
                      r={ringR}
                      stroke={animatedPct >= 1 ? theme.success : theme.primary}
                      strokeWidth={9}
                      fill="none"
                      strokeDasharray={`${ringC} ${ringC}`}
                      strokeDashoffset={ringC * (1 - animatedPct)}
                      strokeLinecap="round"
                      transform="rotate(-90 48 48)"
                    />
                  </Svg>
                  <Text style={[styles.ringPct, { color: theme.text }]}>
                    {localizeDigits(Math.round(animatedPct * 100), lang)}%
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.goalTitle, { color: theme.text, textAlign: isRTL ? 'right' : 'left' }]}>
                    {strings.progress.dailyGoal}
                  </Text>
                  <Text style={[styles.goalSub, { color: theme.textSecondary, textAlign: isRTL ? 'right' : 'left' }]}>
                    {strings.progress.todayMinutes}: {formatMinutesLabel(snapshot.todayFocusMinutes, lang)} /{' '}
                    {formatMinutesLabel(state.dailyGoalMinutes, lang)}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setGoalInput(String(state.dailyGoalMinutes));
                      setGoalModalOpen(true);
                    }}
                    style={[
                      styles.editGoalBtn,
                      { backgroundColor: theme.primarySoft, alignSelf: isRTL ? 'flex-end' : 'flex-start' },
                    ]}
                  >
                    <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>
                      {strings.progress.editGoal}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* 4 Compact KPI Pills (4-col on Desktop, 2x2 on Mobile) */}
            <View style={styles.kpiGrid}>
              {[
                {
                  icon: 'flame-outline',
                  color: theme.primary,
                  val: `${localizeDigits(snapshot.currentStreakDays, lang)} ${strings.progress.days}`,
                  label: strings.progress.streak,
                },
                {
                  icon: 'time-outline',
                  color: theme.info,
                  val: formatMinutesLabel(snapshot.totalFocusMinutes, lang),
                  label: strings.progress.totalStudy,
                },
                {
                  icon: 'trophy-outline',
                  color: theme.warning,
                  val: `${localizeDigits(snapshot.totalCompletedPomodoros, lang)}`,
                  label: strings.progress.totalPomodoros,
                },
                {
                  icon: 'checkmark-done-outline',
                  color: theme.success,
                  val: `${localizeDigits(snapshot.taskCompletionRate, lang)}%`,
                  label: strings.progress.completionRate,
                },
              ].map((kpi) => (
                <View
                  key={kpi.label}
                  style={[
                    styles.kpiCard,
                    {
                      width: isWide ? '23.8%' : '48.4%',
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Ionicons name={kpi.icon as never} size={20} color={kpi.color} />
                  <Text style={[styles.kpiValue, { color: theme.text }]}>{kpi.val}</Text>
                  <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>{kpi.label}</Text>
                </View>
              ))}
            </View>

            {/* Interactive Animated Bar Chart */}
            <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.chartHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>{strings.progress.weeklyChartTitle}</Text>
                <View style={styles.rangeSwitch}>
                  {([7, 14] as const).map((days) => (
                    <TouchableOpacity
                      key={days}
                      onPress={() => {
                        setSelectedDayIdx(null);
                        setRangeDays(days);
                      }}
                      style={[
                        styles.rangeBtn,
                        { backgroundColor: rangeDays === days ? theme.primary : theme.surfaceMuted },
                      ]}
                    >
                      <Text style={{ color: rangeDays === days ? '#FFFFFF' : theme.textSecondary, fontSize: 11, fontWeight: '800' }}>
                        {days === 7 ? strings.progress.range7 : strings.progress.range14}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {selectedDay ? (
                <View style={[styles.dayTooltip, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
                  <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '900' }}>
                    {formatDateChip(selectedDay.dateKey, lang).full}: {formatMinutesLabel(selectedDay.focusMinutes, lang)}
                  </Text>
                </View>
              ) : null}

              <View style={[styles.animatedBarsArea, { borderBottomColor: theme.border }]}>
                {dailySeries.map((pt, idx) => {
                  const targetHeight = Math.max(8, Math.round((pt.focusMinutes / maxMinutes) * 114));
                  const barHeight = barAnimsRef[idx].interpolate({
                    inputRange: [0, 1],
                    outputRange: [4, targetHeight],
                  });
                  const isToday = pt.dateKey === todayKey;
                  const isPeak = peakMinutes > 0 && pt.focusMinutes === peakMinutes;
                  const isSelected = selectedDayIdx === idx;
                  const barColor = isSelected
                    ? theme.accent
                    : isToday
                    ? theme.primary
                    : pt.focusMinutes >= state.dailyGoalMinutes
                    ? theme.success
                    : theme.info;
                  const dayInfo = formatDateChip(pt.dateKey, lang);

                  return (
                    <TouchableOpacity
                      key={pt.dateKey}
                      activeOpacity={0.8}
                      onPress={() => setSelectedDayIdx(idx === selectedDayIdx ? null : idx)}
                      style={styles.barCol}
                    >
                      <View style={styles.barEmojiSlot}>
                        {isPeak ? (
                          <Ionicons name="trophy" size={13} color={theme.warning} />
                        ) : pt.focusMinutes > 0 ? (
                          <Ionicons name="sparkles" size={11} color={theme.primary} />
                        ) : null}
                      </View>
                      <View style={styles.barTrack}>
                        <Animated.View
                          style={[
                            styles.barFill,
                            {
                              height: barHeight,
                              backgroundColor: barColor,
                              opacity: pt.focusMinutes === 0 ? 0.25 : 0.95,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 9.5,
                          color: isToday || isSelected ? theme.primary : theme.textMuted,
                          fontWeight: isToday || isSelected ? '900' : '600',
                          marginTop: 5,
                        }}
                      >
                        {rangeDays === 7 ? dayInfo.weekday : dayInfo.dayNum}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Deep Graphical Insights: Day vs Night Chronotype + 24h Golden Hours */}
            <View style={[isWide ? styles.bentoRow : null]}>
              {/* Day vs Night & 4-Zone Time-of-Day Card */}
              <View style={[styles.chartCard, isWide ? { flex: 1 } : null, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={[styles.chartHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="contrast-outline" size={18} color={theme.primary} />
                    <Text style={[styles.cardTitle, { color: theme.text }]}>
                      {lang === 'fa' ? 'الگوی مطالعه: روز یا شب؟' : 'Day vs. Night Pattern'}
                    </Text>
                  </View>
                </View>

                <View style={[styles.chronotypeBadge, { backgroundColor: theme.primarySoft, borderColor: `${theme.primary}44`, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Ionicons
                    name={timeOfDay.nightMinutes > timeOfDay.dayMinutes ? 'moon' : 'sunny'}
                    size={16}
                    color={theme.primary}
                  />
                  <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '900', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
                    {lang === 'fa' ? timeOfDay.chronotypeFa : timeOfDay.chronotypeEn}
                  </Text>
                </View>

                {/* Visual Day vs Night Split Bar */}
                <View style={[styles.splitLabelsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="sunny-outline" size={14} color="#F59E0B" />
                    <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                      {lang === 'fa' ? `روز: ${localizeDigits(timeOfDay.dayPct, 'fa')}٪` : `Day ${timeOfDay.dayPct}%`}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="moon-outline" size={14} color="#A855F7" />
                    <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                      {lang === 'fa' ? `شب: ${localizeDigits(timeOfDay.nightPct, 'fa')}٪` : `Night ${timeOfDay.nightPct}%`}
                    </Text>
                  </View>
                </View>
                <View style={[styles.splitBarTrack, { backgroundColor: theme.surfaceMuted }]}>
                  <View style={{ width: `${Math.max(4, timeOfDay.dayPct)}%`, height: '100%', backgroundColor: '#F59E0B' }} />
                  <View style={{ flex: 1, height: '100%', backgroundColor: '#A855F7' }} />
                </View>

                {/* 4 Time-of-Day Breakdown Bars */}
                <View style={{ gap: 9, marginTop: 12 }}>
                  {timeOfDay.buckets.map((b) => (
                    <View key={b.id}>
                      <View style={[styles.subjectMetaRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5 }}>
                          <Ionicons name={b.icon as never} size={14} color={b.color} />
                          <Text style={{ color: theme.text, fontSize: 12, fontWeight: '800' }}>
                            {lang === 'fa' ? `${b.labelFa} (${b.rangeFa})` : `${b.labelEn} (${b.rangeEn})`}
                          </Text>
                        </View>
                        <Text style={{ color: theme.textMuted, fontSize: 11.5, fontWeight: '700' }}>
                          {formatMinutesLabel(b.minutes, lang)} ({localizeDigits(b.percentage, lang)}%)
                        </Text>
                      </View>
                      <View style={[styles.subjectTrack, { backgroundColor: theme.surfaceMuted }]}>
                        <View
                          style={{
                            width: `${Math.max(b.minutes > 0 ? 6 : 0, b.percentage)}%`,
                            height: '100%',
                            backgroundColor: b.color,
                            borderRadius: 6,
                          }}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              </View>

              {/* 24-Hour Golden Hours + Weekday Productivity Column */}
              <View style={[isWide ? { flex: 1 } : null]}>
                {/* 24-Hour Graphical Distribution */}
                <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={[styles.chartHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Text style={[styles.cardTitle, { color: theme.text }]}>
                      {lang === 'fa' ? 'ساعت‌های طلایی مطالعه (۲۴ ساعته)' : '24-Hour Focus Clock'}
                    </Text>
                    {peakHourlySlot ? (
                      <View style={[styles.peakPill, { backgroundColor: theme.warningSoft }]}>
                        <Ionicons name="star" size={12} color={theme.warning} />
                        <Text style={{ color: theme.warning, fontSize: 11, fontWeight: '900' }}>
                          {lang === 'fa' ? `اوج: ${peakHourlySlot.labelFa}` : `Peak ${peakHourlySlot.labelEn}`}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={[styles.miniBarsArea, { borderBottomColor: theme.border }]}>
                    {hourlySlots.map((slot) => {
                      const h = slot.minutes > 0 ? Math.max(10, Math.round((slot.minutes / maxHourlyMins) * 84)) : 6;
                      const isPeak = peakHourlySlot?.startHour === slot.startHour;
                      return (
                        <View key={slot.startHour} style={styles.barCol}>
                          <View style={{ height: 88, justifyContent: 'flex-end', width: '100%', alignItems: 'center' }}>
                            <View
                              style={{
                                width: '66%',
                                maxWidth: 22,
                                height: h,
                                borderRadius: 7,
                                backgroundColor: isPeak ? theme.warning : slot.isNight ? '#A855F7' : '#38BDF8',
                                opacity: slot.minutes === 0 ? 0.22 : 0.95,
                              }}
                            />
                          </View>
                          <Text style={{ color: isPeak ? theme.warning : theme.textMuted, fontSize: 9.5, fontWeight: isPeak ? '900' : '700', marginTop: 4 }}>
                            {lang === 'fa' ? slot.labelFa : slot.labelEn}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>

                {/* Weekday Distribution */}
                <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={[styles.chartHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Text style={[styles.cardTitle, { color: theme.text }]}>
                      {lang === 'fa' ? 'پربازده‌ترین روزهای هفته' : 'Best Days of the Week'}
                    </Text>
                    {peakWeekday ? (
                      <Text style={{ color: theme.success, fontSize: 11.5, fontWeight: '900' }}>
                        {lang === 'fa' ? `بهترین روز: ${peakWeekday.shortFa}` : `Best: ${peakWeekday.shortEn}`}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.miniBarsArea, { height: 96, borderBottomColor: theme.border }]}>
                    {weekdayBuckets.map((d) => {
                      const h = d.minutes > 0 ? Math.max(10, Math.round((d.minutes / maxWeekdayMins) * 66)) : 6;
                      const isPeak = peakWeekday?.idx === d.idx;
                      return (
                        <View key={d.idx} style={styles.barCol}>
                          <View style={{ height: 70, justifyContent: 'flex-end', width: '100%', alignItems: 'center' }}>
                            <View
                              style={{
                                width: '62%',
                                maxWidth: 22,
                                height: h,
                                borderRadius: 7,
                                backgroundColor: isPeak ? theme.success : theme.primary,
                                opacity: d.minutes === 0 ? 0.22 : 0.9,
                              }}
                            />
                          </View>
                          <Text style={{ color: isPeak ? theme.success : theme.textMuted, fontSize: 10.5, fontWeight: isPeak ? '900' : '700', marginTop: 4 }}>
                            {lang === 'fa' ? d.shortFa : d.shortEn}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              </View>
            </View>

            {/* Bottom Bento Row: Subject Breakdown + 28-Day Heatmap */}
            <View style={[isWide ? styles.bentoRow : null]}>
              <View style={[styles.chartCard, isWide ? { flex: 1 } : null, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text, textAlign: isRTL ? 'right' : 'left', marginBottom: 10 }]}>
                  {strings.progress.subjectBreakdown}
                </Text>
                {subjectBreakdown.length === 0 ? (
                  <Text style={{ color: theme.textMuted, fontSize: 12.5, textAlign: isRTL ? 'right' : 'left' }}>
                    {lang === 'fa'
                      ? 'بعد از تکمیل اولین پومودورو، نمودار درصدی درس‌ها اینجا پر می‌شود.'
                      : 'Subject share bars animate here once you log a Pomodoro.'}
                  </Text>
                ) : (
                  subjectBreakdown.map((item) => {
                    const subFillW = xpAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['4%', `${Math.max(4, item.percentage)}%`],
                    });
                    return (
                      <View key={item.subject.id} style={{ marginBottom: 11 }}>
                        <View style={[styles.subjectMetaRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                            {lang === 'fa' ? item.subject.nameFa : item.subject.nameEn}
                          </Text>
                          <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                            {formatMinutesLabel(item.minutes, lang)} ({localizeDigits(item.percentage, lang)}%)
                          </Text>
                        </View>
                        <View style={[styles.subjectTrack, { backgroundColor: theme.surfaceMuted }]}>
                          <Animated.View
                            style={{
                              width: subFillW,
                              height: '100%',
                              backgroundColor: item.subject.color,
                              borderRadius: 6,
                            }}
                          />
                        </View>
                      </View>
                    );
                  })
                )}
              </View>

              <View style={[styles.chartCard, isWide ? { flex: 1 } : null, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text, textAlign: isRTL ? 'right' : 'left', marginBottom: 10 }]}>
                  {strings.progress.heatmapTitle}
                </Text>
                <View style={[styles.heatmapGrid, isWide ? { justifyContent: isRTL ? 'flex-end' : 'flex-start' } : null]}>
                  {heatmapSeries.map((pt) => {
                    const ratio = pt.focusMinutes / Math.max(1, state.dailyGoalMinutes);
                    const cellColor =
                      pt.focusMinutes === 0
                        ? theme.surfaceMuted
                        : ratio >= 1
                        ? theme.primary
                        : ratio >= 0.5
                        ? `${theme.primary}B0`
                        : `${theme.primary}55`;
                    return (
                      <View
                        key={pt.dateKey}
                        style={[
                          styles.heatCell,
                          {
                            backgroundColor: cellColor,
                            borderColor: pt.dateKey === todayKey ? theme.text : 'transparent',
                            borderWidth: pt.dateKey === todayKey ? 1.5 : 0,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            </View>
          </>
        ) : panelTab === 'rewards' ? (
          /* PANEL 2: XP Rewards, Fox Evolution & Streak Freeze Shop */
          <>
            {/* Streak Freeze Shop Card */}
            <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.info }]}>
              <View style={[styles.freezeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={[styles.freezeIconWrap, { backgroundColor: theme.infoSoft }]}>
                  <Ionicons name="shield-checkmark" size={28} color={theme.info} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 15, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                    {lang === 'fa' ? 'سپر محافظ استمرار (Streak Freeze)' : 'Streak Freeze Shield'}
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 3, lineHeight: 18, textAlign: isRTL ? 'right' : 'left' }}>
                    {lang === 'fa'
                      ? `موجودی فعلی تو: ${localizeDigits(state.streakFreezes ?? 0, 'fa')} سپر • با ۱۰۰ امتیاز XP یک سپر بخر تا زنجیره ۲۸ روزه‌ات حفظ شود.`
                      : `Owned: ${state.streakFreezes ?? 0} shields • Redeem 100 XP to protect your study streak.`}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => purchaseStreakFreeze()}
                disabled={!canBuyFreeze}
                style={[
                  styles.buyFreezeBtn,
                  {
                    backgroundColor: canBuyFreeze ? theme.info : theme.surfaceMuted,
                    opacity: canBuyFreeze ? 1 : 0.65,
                  },
                ]}
              >
                <Ionicons name="sparkles" size={16} color={canBuyFreeze ? '#FFFFFF' : theme.textMuted} />
                <Text style={{ color: canBuyFreeze ? '#FFFFFF' : theme.textMuted, fontSize: 13, fontWeight: '900' }}>
                  {canBuyFreeze
                    ? lang === 'fa'
                      ? `خرید سپر محافظ (${localizeDigits(STREAK_FREEZE_COST, 'fa')} XP)`
                      : `Redeem Shield (${STREAK_FREEZE_COST} XP)`
                    : lang === 'fa'
                    ? `نیاز به ${localizeDigits(STREAK_FREEZE_COST - state.foxPoints, 'fa')} امتیاز بیشتر`
                    : `Need ${STREAK_FREEZE_COST - state.foxPoints} more XP`}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Fox Evolution Roadmap */}
            <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.cardTitle, { color: theme.text, textAlign: isRTL ? 'right' : 'left', marginBottom: 12 }]}>
                {lang === 'fa' ? 'مسیر تکامل کاراکتر روباه' : 'Fox Evolution Roadmap'}
              </Text>
              <View style={[styles.evolutionGrid, { flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap' }]}>
                {FOX_RANK_TIERS.map((tierObj) => {
                  const unlocked = state.foxPoints >= tierObj.base;
                  const isCurrent = foxRank.tier === tierObj.tier;
                  return (
                    <View
                      key={tierObj.tier}
                      style={[
                        styles.evolutionCard,
                        { width: isWide ? '23.6%' : '48%' },
                        {
                          backgroundColor: isCurrent ? theme.primarySoft : theme.surfaceElevated,
                          borderColor: isCurrent ? theme.primary : unlocked ? tierObj.badgeColor : theme.border,
                          opacity: unlocked ? 1 : 0.55,
                        },
                      ]}
                    >
                      <FoxMascot
                        mood={tierObj.tier >= 3 ? 'celebrate' : 'study'}
                        size={62}
                        theme={theme}
                        level={tierObj.tier}
                        animated={isCurrent}
                      />
                      <Text style={{ color: tierObj.badgeColor, fontSize: 11, fontWeight: '900', marginTop: 4 }}>
                        {localizeDigits(tierObj.base, lang)}+ XP
                      </Text>
                      <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '900', textAlign: 'center', marginTop: 2 }}>
                        {lang === 'fa' ? tierObj.titleFa : tierObj.titleEn}
                      </Text>
                      <Text style={{ color: theme.textSecondary, fontSize: 11, textAlign: 'center', marginTop: 4, lineHeight: 16 }}>
                        {lang === 'fa' ? tierObj.perkFa : tierObj.perkEn}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Achievement Badges */}
            <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.chartHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {lang === 'fa' ? 'نشان‌های دستاورد' : 'Achievement Badges'}
                </Text>
                <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>
                  {localizeDigits(unlockedBadgesCount, lang)} / {localizeDigits(badges.length, lang)}
                </Text>
              </View>

              <View style={styles.badgeGrid}>
                {badges.map((b) => (
                  <View
                    key={b.id}
                    style={[
                      styles.badgeCard,
                      {
                        width: isWide ? '31.8%' : '48.2%',
                        backgroundColor: b.unlocked ? theme.surfaceElevated : theme.bg,
                        borderColor: b.unlocked ? b.color : theme.border,
                        opacity: b.unlocked ? 1 : 0.55,
                      },
                    ]}
                  >
                    <View style={[styles.badgeIconCircle, { backgroundColor: `${b.color}22` }]}>
                      <Ionicons name={b.icon as never} size={22} color={b.unlocked ? b.color : theme.textMuted} />
                    </View>
                    <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '900', textAlign: 'center', marginTop: 6 }}>
                      {lang === 'fa' ? b.titleFa : b.titleEn}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5, textAlign: 'center', marginTop: 3, lineHeight: 15 }}>
                      {lang === 'fa' ? b.descFa : b.descEn}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : (
          /* PANEL 3: Vector Mood & Energy Journal */
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.text, textAlign: isRTL ? 'right' : 'left', marginBottom: 6 }]}>
              {lang === 'fa' ? 'نمودار احساسات و انرژی هفته' : 'Weekly Mood & Energy Waves'}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 14, textAlign: isRTL ? 'right' : 'left' }}>
              {lang === 'fa'
                ? 'نمره‌ی حس‌وحال هر روزت با آیکون‌های برداری و ستون رنگی نمایش داده می‌شود.'
                : 'Your daily mood scores visualized smoothly with custom vector mood badges.'}
            </Text>

            {state.moodLogs.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 18, gap: 10 }}>
                <FoxMascot mood="calm" size={68} theme={theme} level={foxRank.tier} />
                <Text style={{ color: theme.textMuted, fontSize: 13, textAlign: 'center' }}>
                  {lang === 'fa'
                    ? 'هنوز حس امروزت رو ثبت نکردی! از صفحه‌ی پلنر می‌تونی ثبتش کنی.'
                    : 'No mood logged yet — tap today’s mood chip on Planner!'}
                </Text>
              </View>
            ) : (
              <>
                <View style={[styles.moodBarsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {state.moodLogs.slice(0, 7).reverse().map((m) => {
                    const j = dateKeyToJalali(m.dateKey);
                    const colColor = moodBarColor(m.score);
                    const heightPct = 20 + m.score * 16;
                    return (
                      <View key={m.dateKey} style={styles.moodBarCol}>
                        <View style={{ marginBottom: 6 }}>
                          <FoxMoodBadge score={m.score} size={26} />
                        </View>
                        <View style={styles.moodBarBg}>
                          <View
                            style={[
                              styles.moodBarFill,
                              { height: `${heightPct}%`, backgroundColor: colColor },
                            ]}
                          />
                        </View>
                        <Text style={{ color: theme.textMuted, fontSize: 10, marginTop: 4, fontWeight: '700' }}>
                          {localizeDigits(j.jd, lang)}/{localizeDigits(j.jm, lang)}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <View style={{ gap: 8, marginTop: 14 }}>
                  {state.moodLogs.slice(0, 7).map((m) => {
                    const j = dateKeyToJalali(m.dateKey);
                    return (
                      <View
                        key={m.dateKey}
                        style={[
                          styles.moodRow,
                          { backgroundColor: theme.surfaceElevated, flexDirection: isRTL ? 'row-reverse' : 'row' },
                        ]}
                      >
                        <FoxMoodBadge score={m.score} size={30} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', textAlign: isRTL ? 'right' : 'left' }}>
                            {lang === 'fa' ? m.labelFa : m.labelEn} ({localizeDigits(m.score, lang)}/{localizeDigits(5, lang)})
                          </Text>
                          {m.note ? (
                            <Text style={{ color: theme.textSecondary, fontSize: 11.5, textAlign: isRTL ? 'right' : 'left' }}>
                              {m.note}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                          {localizeDigits(j.jd, lang)} {JALALI_MONTH_NAMES_FA[j.jm - 1]}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </View>
        )}
      </ScrollView>

      {/* Shareable Progress Card Modal */}
      <Modal visible={shareCardOpen} transparent animationType="fade" onRequestClose={() => setShareCardOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.shareCardModal, { backgroundColor: theme.surface, borderColor: theme.primary, maxWidth: Math.min(modalMaxWidth, 420) }]}>
            <View style={[styles.chartHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '900' }}>FOX PLANNER</Text>
              <TouchableOpacity onPress={() => setShareCardOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={{ alignItems: 'center', paddingVertical: 10 }}>
              <FoxMascot mood="celebrate" size={96} theme={theme} level={foxRank.tier} animated />
              <Text style={{ color: foxRank.badgeColor, fontSize: 13, fontWeight: '900', marginTop: 8 }}>
                {lang === 'fa' ? foxRank.titleFa : foxRank.titleEn}
              </Text>
              <Text style={{ color: theme.text, fontSize: 22, fontWeight: '900', marginTop: 2 }}>
                {localizeDigits(state.foxPoints, lang)} XP
              </Text>
            </View>

            <View style={[styles.shareStatsRow, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}>
              <View style={styles.shareStatItem}>
                <Text style={{ color: theme.primary, fontSize: 18, fontWeight: '900' }}>
                  {localizeDigits(snapshot.currentStreakDays, lang)}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>{strings.progress.streak}</Text>
              </View>
              <View style={styles.shareStatItem}>
                <Text style={{ color: theme.info, fontSize: 18, fontWeight: '900' }}>
                  {formatMinutesLabel(snapshot.totalFocusMinutes, lang)}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>{strings.progress.totalStudy}</Text>
              </View>
              <View style={styles.shareStatItem}>
                <Text style={{ color: theme.success, fontSize: 18, fontWeight: '900' }}>
                  {localizeDigits(snapshot.totalCompletedPomodoros, lang)}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>{strings.progress.totalPomodoros}</Text>
              </View>
            </View>

            <Text style={{ color: theme.textMuted, fontSize: 11, textAlign: 'center', marginTop: 12 }}>
              {lang === 'fa' ? 'از این کارت اسکرین‌شات بگیر و پیشرفتت رو به اشتراک بذار!' : 'Screenshot this card to share your focus milestone!'}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Goal Modal */}
      <Modal visible={goalModalOpen} transparent animationType="fade" onRequestClose={() => setGoalModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border, maxWidth: modalMaxWidth }]}>
            <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10, textAlign: isRTL ? 'right' : 'left' }]}>
              {strings.progress.editGoal}
            </Text>
            <TextInput
              value={goalInput}
              onChangeText={setGoalInput}
              keyboardType="numeric"
              style={[
                styles.goalInput,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border, color: theme.text },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                onPress={() => {
                  setDailyGoalMinutes(parseInt(goalInput, 10) || 120);
                  setGoalModalOpen(false);
                }}
                style={[styles.goalSaveBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{strings.planner.save}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setGoalModalOpen(false)}
                style={[styles.goalCancelBtn, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>{strings.planner.cancel}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  topHeader: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 6, gap: 10 },
  headerBar: { alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleCluster: { alignItems: 'center', gap: 8 },
  headerRightGroup: { alignItems: 'center', gap: 8 },
  shareTriggerBtn: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  pageTitle: { fontSize: 20, fontWeight: '900' },
  segmentBar: { borderRadius: 18, borderWidth: 1, padding: 5, gap: 4 },
  segmentBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, borderRadius: 13 },
  scrollContent: { padding: 18, paddingBottom: 110 },
  bentoRow: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  foxRankCard: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12, marginBottom: 12 },
  foxRankTop: { alignItems: 'center', gap: 14 },
  xpTrack: { height: 9, borderRadius: 5, overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 5 },
  goalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  ringPct: { position: 'absolute', fontSize: 16, fontWeight: '900' },
  goalTitle: { fontSize: 16, fontWeight: '800' },
  goalSub: { fontSize: 12, marginTop: 4 },
  editGoalBtn: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  kpiCard: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 4 },
  kpiValue: { fontSize: 17, fontWeight: '900', marginTop: 4 },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  chartCard: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2 },
  chartHeader: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: '900' },
  rangeSwitch: { flexDirection: 'row', gap: 6 },
  rangeBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  dayTooltip: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  animatedBarsArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 160,
    paddingTop: 10,
    borderBottomWidth: 1,
    gap: 4,
  },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  barEmojiSlot: { height: 18, justifyContent: 'center', alignItems: 'center' },
  barTrack: { height: 114, justifyContent: 'flex-end', width: '100%', alignItems: 'center' },
  barFill: { width: '68%', minWidth: 8, maxWidth: 26, borderRadius: 8 },
  subjectMetaRow: { justifyContent: 'space-between', marginBottom: 5 },
  subjectTrack: { height: 9, borderRadius: 6, overflow: 'hidden' },
  heatmapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  heatCell: { width: '12.2%', aspectRatio: 1, borderRadius: 7 },
  heatCellWide: { width: 32, height: 32, aspectRatio: undefined, borderRadius: 8 },
  freezeRow: { alignItems: 'center', gap: 12, marginBottom: 12 },
  freezeIconWrap: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  buyFreezeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 14,
  },
  chronotypeBadge: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 13,
    borderWidth: 1,
    marginBottom: 12,
  },
  splitLabelsRow: {
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  splitBarTrack: {
    height: 10,
    borderRadius: 6,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  peakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  miniBarsArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 114,
    borderBottomWidth: 1,
    gap: 4,
    paddingBottom: 6,
  },
  evolutionGrid: { gap: 10 },
  evolutionCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 13,
    alignItems: 'center',
  },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badgeCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    alignItems: 'center',
  },
  badgeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodBarsRow: { height: 155, alignItems: 'flex-end', justifyContent: 'space-around', gap: 6, paddingTop: 10 },
  moodBarCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  moodBarBg: { width: '58%', maxWidth: 26, height: 95, justifyContent: 'flex-end', alignItems: 'center' },
  moodBarFill: { width: '100%', borderRadius: 9 },
  moodRow: { borderRadius: 16, padding: 11, alignItems: 'center', gap: 10 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: { width: '100%', borderRadius: 22, borderWidth: 1, padding: 18 },
  shareCardModal: {
    width: '100%',
    borderRadius: 28,
    borderWidth: 1.5,
    padding: 20,
  },
  shareStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    marginTop: 10,
  },
  shareStatItem: { alignItems: 'center', gap: 3 },
  goalInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, fontWeight: '700' },
  goalSaveBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
  goalCancelBtn: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
});
