import type { StudySession, Subject, TaskItem } from '../types/planner';
import { getTrailingDateKeys, shiftDateKey, toDateKey } from './dateUtils';

export interface DailyStudyPoint {
  dateKey: string;
  focusMinutes: number;
  sessionsCount: number;
}

export interface SubjectBreakdownItem {
  subject: Subject;
  minutes: number;
  percentage: number;
}

export interface ProgressSnapshot {
  totalFocusMinutes: number;
  totalCompletedPomodoros: number;
  todayFocusMinutes: number;
  currentStreakDays: number;
  taskCompletionRate: number;
  completedTasksCount: number;
  totalTasksCount: number;
}

export interface TimeOfDayBucket {
  id: 'morning' | 'afternoon' | 'evening' | 'night';
  icon: string;
  color: string;
  labelFa: string;
  labelEn: string;
  rangeFa: string;
  rangeEn: string;
  minutes: number;
  percentage: number;
}

export interface TimeOfDayProfile {
  buckets: TimeOfDayBucket[];
  dayMinutes: number;
  nightMinutes: number;
  dayPct: number;
  nightPct: number;
  chronotypeFa: string;
  chronotypeEn: string;
  peakBucketId: 'morning' | 'afternoon' | 'evening' | 'night' | null;
}

export interface HourlySlot {
  startHour: number;
  endHour: number;
  labelFa: string;
  labelEn: string;
  minutes: number;
  isNight: boolean;
}

export interface WeekdayBucket {
  /** 0 = Saturday .. 6 = Friday (Iranian week order) */
  idx: number;
  shortFa: string;
  shortEn: string;
  minutes: number;
}

/** Computes study streak: counts consecutive days with focus sessions ending today or yesterday. */
export function computeStudyStreak(sessions: StudySession[], referenceDateKey: string = toDateKey()): number {
  const activeDates = new Set(
    sessions.filter((s) => s.phase === 'focus' && s.durationMinutes > 0).map((s) => s.dateKey)
  );
  if (activeDates.size === 0) return 0;

  let cursor = activeDates.has(referenceDateKey)
    ? referenceDateKey
    : shiftDateKey(referenceDateKey, -1);

  if (!activeDates.has(cursor)) return 0;

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

/** Builds daily study totals for the trailing `days` window. */
export function buildDailySeries(
  sessions: StudySession[],
  days: number,
  endDateKey: string = toDateKey()
): DailyStudyPoint[] {
  const dateKeys = getTrailingDateKeys(days, endDateKey);
  const byDate = new Map<string, { minutes: number; count: number }>();

  for (const s of sessions) {
    if (s.phase !== 'focus') continue;
    const prev = byDate.get(s.dateKey) ?? { minutes: 0, count: 0 };
    byDate.set(s.dateKey, {
      minutes: prev.minutes + Math.max(0, s.durationMinutes),
      count: prev.count + 1,
    });
  }

  return dateKeys.map((dateKey) => {
    const entry = byDate.get(dateKey);
    return {
      dateKey,
      focusMinutes: entry?.minutes ?? 0,
      sessionsCount: entry?.count ?? 0,
    };
  });
}

/** Aggregates completed focus time per subject, sorted descending. */
export function buildSubjectBreakdown(
  sessions: StudySession[],
  subjects: Subject[]
): SubjectBreakdownItem[] {
  const focusSessions = sessions.filter((s) => s.phase === 'focus' && s.durationMinutes > 0);
  const totalMinutes = focusSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const totalsBySubject = new Map<string, number>();

  for (const s of focusSessions) {
    totalsBySubject.set(s.subjectId, (totalsBySubject.get(s.subjectId) ?? 0) + s.durationMinutes);
  }

  return subjects
    .map((subject) => {
      const minutes = totalsBySubject.get(subject.id) ?? 0;
      const percentage = totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0;
      return { subject, minutes, percentage };
    })
    .filter((item) => item.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}

/** Computes Day vs. Night study chronotype and 4 time-of-day zones from session timestamps. */
export function buildTimeOfDayProfile(sessions: StudySession[]): TimeOfDayProfile {
  const totals = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  let dayMinutes = 0;
  let nightMinutes = 0;

  for (const s of sessions) {
    if (s.phase !== 'focus' || s.durationMinutes <= 0) continue;
    const hour = new Date(s.completedAt).getHours();
    const mins = s.durationMinutes;

    if (hour >= 5 && hour < 12) {
      totals.morning += mins;
      dayMinutes += mins;
    } else if (hour >= 12 && hour < 17) {
      totals.afternoon += mins;
      dayMinutes += mins;
    } else if (hour >= 17 && hour < 21) {
      totals.evening += mins;
      nightMinutes += mins;
    } else {
      totals.night += mins;
      nightMinutes += mins;
    }
  }

  const grandTotal = dayMinutes + nightMinutes;
  const pct = (v: number) => (grandTotal > 0 ? Math.round((v / grandTotal) * 100) : 0);

  const buckets: TimeOfDayBucket[] = [
    {
      id: 'morning',
      icon: 'sunny-outline',
      color: '#F59E0B',
      labelFa: 'صبح و سحر',
      labelEn: 'Morning',
      rangeFa: '۵ تا ۱۲',
      rangeEn: '05–12',
      minutes: totals.morning,
      percentage: pct(totals.morning),
    },
    {
      id: 'afternoon',
      icon: 'partly-sunny-outline',
      color: '#38BDF8',
      labelFa: 'ظهر و بعدازظهر',
      labelEn: 'Afternoon',
      rangeFa: '۱۲ تا ۱۷',
      rangeEn: '12–17',
      minutes: totals.afternoon,
      percentage: pct(totals.afternoon),
    },
    {
      id: 'evening',
      icon: 'cloudy-night-outline',
      color: '#F97316',
      labelFa: 'عصر و غروب',
      labelEn: 'Evening',
      rangeFa: '۱۷ تا ۲۱',
      rangeEn: '17–21',
      minutes: totals.evening,
      percentage: pct(totals.evening),
    },
    {
      id: 'night',
      icon: 'moon-outline',
      color: '#A855F7',
      labelFa: 'شب‌زنده‌داری',
      labelEn: 'Late Night',
      rangeFa: '۲۱ تا ۵',
      rangeEn: '21–05',
      minutes: totals.night,
      percentage: pct(totals.night),
    },
  ];

  let peakBucketId: TimeOfDayProfile['peakBucketId'] = null;
  if (grandTotal > 0) {
    const sorted = [...buckets].sort((a, b) => b.minutes - a.minutes);
    peakBucketId = sorted[0].id;
  }

  const chronotypeMap: Record<'morning' | 'afternoon' | 'evening' | 'night', { fa: string; en: string }> = {
    morning: { fa: 'سحرخیز پرانرژی (مطالعه‌گر روز)', en: 'Early Bird (Daytime Learner)' },
    afternoon: { fa: 'متمرکزِ میانه روز', en: 'Midday Deep Thinker' },
    evening: { fa: 'پربازدهِ عصر و غروب', en: 'Golden Hour Scholar' },
    night: { fa: 'جغد شب (تمرکز در سکوت شب)', en: 'Night Owl (Midnight Focus)' },
  };

  const chronotype = peakBucketId
    ? chronotypeMap[peakBucketId]
    : { fa: 'هنوز الگوی ساعتی ثبت نشده', en: 'Log a focus session to discover' };

  return {
    buckets,
    dayMinutes,
    nightMinutes,
    dayPct: grandTotal > 0 ? Math.round((dayMinutes / grandTotal) * 100) : 50,
    nightPct: grandTotal > 0 ? Math.round((nightMinutes / grandTotal) * 100) : 50,
    chronotypeFa: chronotype.fa,
    chronotypeEn: chronotype.en,
    peakBucketId,
  };
}

/** Groups focus minutes into 8 crisp 3-hour blocks across the 24-hour clock. */
export function buildHourlyDistribution(sessions: StudySession[]): HourlySlot[] {
  const slots: HourlySlot[] = [
    { startHour: 0, endHour: 3, labelFa: '۰-۳', labelEn: '0-3', minutes: 0, isNight: true },
    { startHour: 3, endHour: 6, labelFa: '۳-۶', labelEn: '3-6', minutes: 0, isNight: true },
    { startHour: 6, endHour: 9, labelFa: '۶-۹', labelEn: '6-9', minutes: 0, isNight: false },
    { startHour: 9, endHour: 12, labelFa: '۹-۱۲', labelEn: '9-12', minutes: 0, isNight: false },
    { startHour: 12, endHour: 15, labelFa: '۱۲-۱۵', labelEn: '12-15', minutes: 0, isNight: false },
    { startHour: 15, endHour: 18, labelFa: '۱۵-۱۸', labelEn: '15-18', minutes: 0, isNight: false },
    { startHour: 18, endHour: 21, labelFa: '۱۸-۲۱', labelEn: '18-21', minutes: 0, isNight: true },
    { startHour: 21, endHour: 24, labelFa: '۲۱-۲۴', labelEn: '21-24', minutes: 0, isNight: true },
  ];

  for (const s of sessions) {
    if (s.phase !== 'focus' || s.durationMinutes <= 0) continue;
    const h = new Date(s.completedAt).getHours();
    const bucketIdx = Math.min(7, Math.floor(h / 3));
    slots[bucketIdx].minutes += s.durationMinutes;
  }

  return slots;
}

/** Aggregates study minutes by day of week (Saturday .. Friday). */
export function buildWeekdayDistribution(sessions: StudySession[]): WeekdayBucket[] {
  const days: WeekdayBucket[] = [
    { idx: 0, shortFa: 'ش', shortEn: 'Sa', minutes: 0 },
    { idx: 1, shortFa: 'ی', shortEn: 'Su', minutes: 0 },
    { idx: 2, shortFa: 'د', shortEn: 'Mo', minutes: 0 },
    { idx: 3, shortFa: 'س', shortEn: 'Tu', minutes: 0 },
    { idx: 4, shortFa: 'چ', shortEn: 'We', minutes: 0 },
    { idx: 5, shortFa: 'پ', shortEn: 'Th', minutes: 0 },
    { idx: 6, shortFa: 'ج', shortEn: 'Fr', minutes: 0 },
  ];

  for (const s of sessions) {
    if (s.phase !== 'focus' || s.durationMinutes <= 0) continue;
    const [yr, mo, dy] = s.dateKey.split('-').map(Number);
    const d = new Date(yr || 2026, (mo || 1) - 1, dy || 1);
    // JS getDay(): 0=Sun..6=Sat -> map Sat(6)->0, Sun(0)->1 .. Fri(5)->6
    const irIdx = (d.getDay() + 1) % 7;
    days[irIdx].minutes += s.durationMinutes;
  }

  return days;
}

/** Computes top-level KPI metrics for Progress and Planner dashboards. */
export function computeProgressSnapshot(
  sessions: StudySession[],
  tasks: TaskItem[],
  todayKey: string = toDateKey()
): ProgressSnapshot {
  const focusSessions = sessions.filter((s) => s.phase === 'focus');
  const totalFocusMinutes = focusSessions.reduce((sum, s) => sum + Math.max(0, s.durationMinutes), 0);
  const todayFocusMinutes = focusSessions
    .filter((s) => s.dateKey === todayKey)
    .reduce((sum, s) => sum + Math.max(0, s.durationMinutes), 0);

  const completedTasksCount = tasks.filter((t) => t.completed).length;
  const totalTasksCount = tasks.length;
  const taskCompletionRate = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  return {
    totalFocusMinutes,
    totalCompletedPomodoros: focusSessions.length,
    todayFocusMinutes,
    currentStreakDays: computeStudyStreak(sessions, todayKey),
    taskCompletionRate,
    completedTasksCount,
    totalTasksCount,
  };
}
