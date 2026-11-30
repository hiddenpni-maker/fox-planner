import type { FoxPlannerState } from '../types/planner';
import { shiftDateKey } from './dateUtils';
import type { ProgressSnapshot } from './analytics';

export const STREAK_FREEZE_COST = 100;

export type FoxEvolutionTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface FoxRankInfo {
  tier: FoxEvolutionTier;
  titleFa: string;
  titleEn: string;
  perkFa: string;
  perkEn: string;
  base: number;
  nextAt: number;
  badgeColor: string;
}

export const FOX_RANK_TIERS: FoxRankInfo[] = [
  {
    tier: 1,
    titleFa: 'روباه کنجکاو',
    titleEn: 'Curious Kit',
    perkFa: 'شروع سفر مطالعه و دسترسی به تایمر هوشمند',
    perkEn: 'Begin your study journey with smart focus tools',
    base: 0,
    nextAt: 50,
    badgeColor: '#52C49A',
  },
  {
    tier: 2,
    titleFa: 'روباه کاوشگر',
    titleEn: 'Forest Scout',
    perkFa: 'باز شدن عینک مطالعه کلاسیک روباه',
    perkEn: 'Unlocks classic scholar study glasses',
    base: 50,
    nextAt: 150,
    badgeColor: '#38BDF8',
  },
  {
    tier: 3,
    titleFa: 'شاگرد کوشا',
    titleEn: 'Rising Scholar',
    perkFa: 'افزوده شدن ستاره درخشان تمرکز کنار روباه',
    perkEn: 'Adds glowing focus star beside your Fox',
    base: 150,
    nextAt: 300,
    badgeColor: '#6366F1',
  },
  {
    tier: 4,
    titleFa: 'روباه استراتژیست',
    titleEn: 'Study Strategist',
    perkFa: 'باز شدن هدبند نقره‌ای نظم و برنامه‌ریزی',
    perkEn: 'Unlocks silver strategist headband',
    base: 300,
    nextAt: 500,
    badgeColor: '#94A3B8',
  },
  {
    tier: 5,
    titleFa: 'استاد تمرکز',
    titleEn: 'Focus Master',
    perkFa: 'هدبند طلایی استاد + هاله نورانی تمرکز',
    perkEn: 'Golden master headband + radiant aura ring',
    base: 500,
    nextAt: 800,
    badgeColor: '#E8915E',
  },
  {
    tier: 6,
    titleFa: 'نگهبان زمان',
    titleEn: 'Time Guardian',
    perkFa: 'تاج یاقوتی + هاله دوتایی محافظ زمان',
    perkEn: 'Ruby crown + dual-ring guardian aura',
    base: 800,
    nextAt: 1200,
    badgeColor: '#EC4899',
  },
  {
    tier: 7,
    titleFa: 'حکیم جنگل فاکس',
    titleEn: 'Forest Sage',
    perkFa: 'تاج زمردی حکمت + ستاره‌های دوتایی',
    perkEn: 'Emerald sage crown + twin starlight',
    base: 1200,
    nextAt: 2000,
    badgeColor: '#10B981',
  },
  {
    tier: 8,
    titleFa: 'اسطوره افسانه‌ای فاکس',
    titleEn: 'Mythic Fox Legend',
    perkFa: 'تاج سلطنتی طلایی + هاله سه‌لایه افسانه‌ای',
    perkEn: 'Royal golden crown + mythic triple aura',
    base: 2000,
    nextAt: 3500,
    badgeColor: '#F59E0B',
  },
];

export function getFoxRank(xp: number): FoxRankInfo {
  for (let i = FOX_RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (xp >= FOX_RANK_TIERS[i].base) {
      const tierObj = FOX_RANK_TIERS[i];
      if (i === FOX_RANK_TIERS.length - 1) {
        return { ...tierObj, nextAt: Math.max(3500, xp) };
      }
      return tierObj;
    }
  }
  return FOX_RANK_TIERS[0];
}

export interface AchievementBadge {
  id: string;
  icon: string;
  color: string;
  titleFa: string;
  titleEn: string;
  descFa: string;
  descEn: string;
  unlocked: boolean;
}

export function evaluateBadges(state: FoxPlannerState, snapshot: ProgressSnapshot): AchievementBadge[] {
  const completedTasks = state.tasks.filter((t) => t.completed).length;
  const totalHabitTicks = state.wellnessLogs.reduce((sum, l) => sum + l.completedHabitIds.length, 0);
  const focusSessions = state.sessions.filter((s) => s.phase === 'focus' && s.durationMinutes > 0);
  const hasEarlySession = focusSessions.some((s) => {
    const h = new Date(s.completedAt).getHours();
    return h >= 5 && h < 10;
  });
  const hasNightSession = focusSessions.some((s) => {
    const h = new Date(s.completedAt).getHours();
    return h >= 22 || h < 4;
  });

  return [
    {
      id: 'first-step',
      icon: 'rocket-outline',
      color: '#E8915E',
      titleFa: 'شروع‌کننده مصمم',
      titleEn: 'First Spark',
      descFa: 'اولین تسک یا پومودورو را کامل کن',
      descEn: 'Complete your first task or Pomodoro',
      unlocked: completedTasks >= 1 || snapshot.totalCompletedPomodoros >= 1,
    },
    {
      id: 'streak-3',
      icon: 'flame-outline',
      color: '#FB923C',
      titleFa: 'جرقه‌ی استمرار',
      titleEn: '3-Day Spark',
      descFa: '۳ روز پیاپی مطالعه ثبت کن',
      descEn: 'Reach a 3-day study streak',
      unlocked: snapshot.currentStreakDays >= 3,
    },
    {
      id: 'streak-7',
      icon: 'bonfire-outline',
      color: '#F59E0B',
      titleFa: 'استمرار ۷ روزه',
      titleEn: '7-Day Streak',
      descFa: '۷ روز پیاپی مطالعه ثبت کن',
      descEn: 'Maintain a 7-day study streak',
      unlocked: snapshot.currentStreakDays >= 7,
    },
    {
      id: 'streak-21',
      icon: 'diamond-outline',
      color: '#10B981',
      titleFa: 'عادت آهنین ۲۱ روزه',
      titleEn: '21-Day Habit Master',
      descFa: '۲۱ روز متوالی مطالعه برای ساخت عادت',
      descEn: '21 consecutive days of focus',
      unlocked: snapshot.currentStreakDays >= 21,
    },
    {
      id: 'pomodoro-pro',
      icon: 'timer-outline',
      color: '#38BDF8',
      titleFa: 'استاد پومودورو',
      titleEn: 'Pomodoro Pro',
      descFa: '۱۰ جلسه تمرکز کامل ثبت کن',
      descEn: 'Complete 10 focus sessions',
      unlocked: snapshot.totalCompletedPomodoros >= 10,
    },
    {
      id: 'pomodoro-marathon',
      icon: 'stopwatch-outline',
      color: '#6366F1',
      titleFa: 'ماراتن تمرکز',
      titleEn: 'Focus Marathon',
      descFa: '۲۵ جلسه پومودورو را کامل کن',
      descEn: 'Complete 25 Pomodoro sessions',
      unlocked: snapshot.totalCompletedPomodoros >= 25,
    },
    {
      id: 'early-bird',
      icon: 'sunny-outline',
      color: '#FBBF24',
      titleFa: 'سحرخیز طلایی',
      titleEn: 'Early Bird',
      descFa: 'یک جلسه مطالعه بین ساعت ۵ تا ۱۰ صبح ثبت کن',
      descEn: 'Complete a session between 5–10 AM',
      unlocked: hasEarlySession,
    },
    {
      id: 'night-owl',
      icon: 'moon-outline',
      color: '#A855F7',
      titleFa: 'جغد شب',
      titleEn: 'Night Owl',
      descFa: 'یک جلسه مطالعه بین ساعت ۲۲ تا ۴ بامداد ثبت کن',
      descEn: 'Complete a session between 10 PM–4 AM',
      unlocked: hasNightSession,
    },
    {
      id: 'task-crusher',
      icon: 'checkmark-done-circle-outline',
      color: '#22C55E',
      titleFa: 'فاتح برنامه‌ها',
      titleEn: 'Task Crusher',
      descFa: '۱۰ تسک مختلف را به اتمام برسان',
      descEn: 'Finish 10 planned tasks',
      unlocked: completedTasks >= 10,
    },
    {
      id: 'note-architect',
      icon: 'journal-outline',
      color: '#C084FC',
      titleFa: 'نوت‌بردار حرفه‌ای',
      titleEn: 'Note Architect',
      descFa: 'حداقل ۳ جزوه و نوت ثبت کن',
      descEn: 'Create at least 3 study notes',
      unlocked: state.notes.length >= 3,
    },
    {
      id: 'wellness-hero',
      icon: 'heart-outline',
      color: '#52C49A',
      titleFa: 'قهرمان سلامت',
      titleEn: 'Wellness Hero',
      descFa: '۵ عادت سلامتی را تیک بزن',
      descEn: 'Check off 5 wellness habits',
      unlocked: totalHabitTicks >= 5,
    },
    {
      id: 'mood-tracker',
      icon: 'happy-outline',
      color: '#EC4899',
      titleFa: 'خودآگاهی روزانه',
      titleEn: 'Mood Mindful',
      descFa: '۳ روز حال‌وهوای خودت را ثبت کن',
      descEn: 'Log your daily mood 3 times',
      unlocked: state.moodLogs.length >= 3,
    },
    {
      id: 'xp-collector',
      icon: 'star-outline',
      color: '#F59E0B',
      titleFa: 'کلکسیونر امتیاز',
      titleEn: 'XP Collector',
      descFa: 'به ۲۰۰ امتیاز XP برس',
      descEn: 'Reach 200 Fox XP',
      unlocked: state.foxPoints >= 200,
    },
    {
      id: 'fox-elite',
      icon: 'ribbon-outline',
      color: '#F43F5E',
      titleFa: 'نخبه جنگل فاکس',
      titleEn: 'Fox Forest Elite',
      descFa: 'به ۵۰۰ امتیاز XP و سطح استاد تمرکز برس',
      descEn: 'Reach 500 Fox XP (Focus Master)',
      unlocked: state.foxPoints >= 500,
    },
  ];
}

export interface MoodPomodoroRecommendation {
  presetNameFa: string;
  presetNameEn: string;
  reasonFa: string;
  reasonEn: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
}

export function getMoodPomodoroRecommendation(score: 1 | 2 | 3 | 4 | 5): MoodPomodoroRecommendation {
  if (score <= 2) {
    return {
      presetNameFa: 'اسپرینت سبک ۱۵/۳',
      presetNameEn: 'Light Sprint 15/3',
      reasonFa: 'چون امروز انرژیت کمتره، با بلوک‌های ۱۵ دقیقه‌ای بدون فشار شروع کن.',
      reasonEn: 'Energy is low today — start gently with 15-minute sprint blocks.',
      focusMinutes: 15,
      shortBreakMinutes: 3,
      longBreakMinutes: 10,
    };
  }
  if (score === 3) {
    return {
      presetNameFa: 'کلاسیک متعادل ۲۵/۵',
      presetNameEn: 'Balanced Classic 25/5',
      reasonFa: 'حال امروزت متعادله؛ ریتم استاندارد ۲۵/۵ بهترین بازده رو بهت میده.',
      reasonEn: 'Steady mood today — classic 25/5 keeps you smoothly in flow.',
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
    };
  }
  return {
    presetNameFa: 'مطالعه عمیق ۵۰/۱۰',
    presetNameEn: 'Deep Work 50/10',
    reasonFa: 'انرژیت بالاست! الان بهترین زمان برای بلوک‌های ۵۰ دقیقه‌ای و کارهای سنگینه.',
    reasonEn: 'High energy today — lock into 50/10 deep focus blocks!',
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 25,
  };
}

export const SPACED_REPETITION_OFFSETS = [1, 3, 7, 30] as const;

export function buildSpacedRepetitionDates(baseDateKey: string): Array<{ offsetDays: number; dateKey: string }> {
  return SPACED_REPETITION_OFFSETS.map((offsetDays) => ({
    offsetDays,
    dateKey: shiftDateKey(baseDateKey, offsetDays),
  }));
}
