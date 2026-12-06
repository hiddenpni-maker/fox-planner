import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import test from 'node:test';
import {
  buildDailySeries,
  buildHourlyDistribution,
  buildSubjectBreakdown,
  buildTimeOfDayProfile,
  buildWeekdayDistribution,
  computeProgressSnapshot,
  computeStudyStreak,
} from '../utils/analytics';
import { getTrailingDateKeys, shiftDateKey, toDateKey } from '../utils/dateUtils';
import {
  constantTimeEqual,
  createPinRecord,
  isValidPinFormat,
  parseAndValidateBackup,
  sanitizeFileName,
  verifyPinRecord,
} from '../utils/security';
import { buildSeedState } from '../data/seedData';
import { getTheme, THEME_PRESETS } from '../theme/tokens';
import { buildScaledTextStyle, FONT_PRESETS, FONT_SCALE_PRESETS } from '../theme/typography';
import type { NoteItem, StudySession, Subject, TaskItem } from '../types/planner';
import { extractFlashcardsFromNotes, parseTimeLabelToMinutes } from '../utils/flashcards';
import { buildGeminiModelCandidates, buildPniStudyContext, FREE_DAILY_AI_LIMIT, getAiQuotaStatus } from '../utils/pniAi';
import {
  buildJalaliMonthGrid,
  dateKeyToJalali,
  gregorianToJalali,
  jalaliToDateKey,
  jalaliToGregorian,
} from '../utils/jalaliCalendar';
import { applyTextTone, applyTextToneDeep } from '../i18n/textTones';
import { buildPlayfulReminderCopy } from '../utils/reminderCopy';
import {
  buildSpacedRepetitionDates,
  evaluateBadges,
  getFoxRank,
  getMoodPomodoroRecommendation,
  STREAK_FREEZE_COST,
} from '../utils/rewards';
import { RELEASE_CONFIG } from '../config/releaseConfig';
import {
  checkForGitHubUpdate,
  compareSemver,
  isSafeHttpsUrl,
  isStaleCachedApkFile,
  parseVersionManifest,
} from '../utils/updater';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { injectAbiSplitsGradle } = require('../../plugins/withAbiSplits') as {
  injectAbiSplitsGradle: (s: string) => string;
};

const nodeCryptoProvider = {
  async digestSha256Hex(input: string): Promise<string> {
    return createHash('sha256').update(input, 'utf8').digest('hex');
  },
  randomHex(byteCount: number): string {
    return randomBytes(byteCount).toString('hex');
  },
};

test('dateUtils shifts calendar days without UTC drift', () => {
  assert.equal(shiftDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDateKey('2024-03-01', -1), '2024-02-29');
  assert.deepEqual(getTrailingDateKeys(3, '2026-11-25'), ['2026-11-23', '2026-11-24', '2026-11-25']);
  assert.equal(toDateKey(new Date(2026, 10, 25, 23, 59)), '2026-11-25');
});

test('analytics computes streak, subject breakdown, and completion rate accurately', () => {
  const subjects: Subject[] = [
    { id: 'math', nameFa: 'ریاضی', nameEn: 'Math', color: '#F97316', icon: 'book' },
    { id: 'code', nameFa: 'کد', nameEn: 'Code', color: '#38BDF8', icon: 'code' },
  ];
  const sessions: StudySession[] = [
    { id: '1', dateKey: '2026-11-25', subjectId: 'math', phase: 'focus', durationMinutes: 50, completedAt: 3 },
    { id: '2', dateKey: '2026-11-24', subjectId: 'code', phase: 'focus', durationMinutes: 25, completedAt: 2 },
    { id: '3', dateKey: '2026-11-23', subjectId: 'math', phase: 'focus', durationMinutes: 25, completedAt: 1 },
    { id: '4', dateKey: '2026-11-21', subjectId: 'math', phase: 'focus', durationMinutes: 60, completedAt: 0 },
    { id: '5', dateKey: '2026-11-25', subjectId: 'math', phase: 'shortBreak', durationMinutes: 5, completedAt: 4 },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'A',
      dateKey: '2026-11-25',
      subjectId: 'math',
      priority: 'high',
      estimatedPomodoros: 2,
      completedPomodoros: 2,
      completed: true,
      subtasks: [],
      createdAt: 1,
    },
    {
      id: 't2',
      title: 'B',
      dateKey: '2026-11-25',
      subjectId: 'code',
      priority: 'medium',
      estimatedPomodoros: 1,
      completedPomodoros: 0,
      completed: false,
      subtasks: [],
      createdAt: 2,
    },
  ];

  assert.equal(computeStudyStreak(sessions, '2026-11-25'), 3);
  assert.equal(computeStudyStreak(sessions, '2026-11-26'), 3);
  assert.equal(computeStudyStreak(sessions, '2026-11-27'), 0);

  const snap = computeProgressSnapshot(sessions, tasks, '2026-11-25');
  assert.equal(snap.totalFocusMinutes, 160);
  assert.equal(snap.todayFocusMinutes, 50);
  assert.equal(snap.totalCompletedPomodoros, 4);
  assert.equal(snap.taskCompletionRate, 50);

  const series = buildDailySeries(sessions, 3, '2026-11-25');
  assert.deepEqual(
    series.map((d) => d.focusMinutes),
    [25, 25, 50]
  );

  const breakdown = buildSubjectBreakdown(sessions, subjects);
  assert.equal(breakdown[0].subject.id, 'math');
  assert.equal(breakdown[0].minutes, 135);
  assert.equal(breakdown[0].percentage, 84);
});

test('security validates PIN hashes, constant-time equality, filenames, and backups', async () => {
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('123456'), true);
  assert.equal(isValidPinFormat('123'), false);
  assert.equal(isValidPinFormat('12ab'), false);

  assert.equal(constantTimeEqual('abc', 'abc'), true);
  assert.equal(constantTimeEqual('abc', 'abd'), false);
  assert.equal(constantTimeEqual('abc', 'ab'), false);

  const rec = await createPinRecord('2580', nodeCryptoProvider);
  assert.equal(rec.salt.length, 32);
  assert.equal(rec.hash.length, 64);
  assert.equal(await verifyPinRecord('2580', rec.salt, rec.hash, nodeCryptoProvider), true);
  assert.equal(await verifyPinRecord('2581', rec.salt, rec.hash, nodeCryptoProvider), false);

  assert.equal(sanitizeFileName('../../evil\\name?.jpg'), '._._evil_name_.jpg');
  assert.equal(parseAndValidateBackup('{"invalid":true}'), null);

  const seed = buildSeedState();
  const restored = parseAndValidateBackup(JSON.stringify(seed));
  if (!restored) {
    assert.fail('Expected valid seed backup to parse cleanly');
  }
  assert.equal(restored.subjects.length, seed.subjects.length);
  assert.equal(restored.dailyGoalMinutes, 120);
  assert.equal(restored.tasks.length, 0);
  assert.equal(restored.notes.length, 0);
  assert.equal(restored.sessions.length, 0);
  assert.equal(getTheme('light').id, 'warmPaper');
  assert.equal(getTheme('dark').id, 'midnightSage');
  assert.equal(Object.keys(THEME_PRESETS).length, 8);
  assert.equal(THEME_PRESETS.forestFox.pattern, 'forest');
  assert.equal(THEME_PRESETS.sakuraBlossom.category, 'patterned');
  assert.equal(THEME_PRESETS.midnightSage.category, 'minimal');
});

test('clean seed workspace starts without sample tasks, notes, or sessions', () => {
  const seed = buildSeedState();
  assert.equal(seed.tasks.length, 0);
  assert.equal(seed.notes.length, 0);
  assert.equal(seed.sessions.length, 0);
  assert.equal(seed.reminders.length, 0);
  assert.equal(seed.calendarEvents.length, 0);
  assert.equal(seed.moodLogs.length, 0);
  assert.equal(seed.subjects.length, 1);
  assert.equal(seed.subjects[0].id, 'subj-general');
  assert.equal(seed.hasCompletedOnboarding, false);
});

test('jalaliCalendar converts dates accurately and includes student & cultural occasions', () => {
  const j = gregorianToJalali(2026, 11, 25);
  assert.deepEqual(j, { jy: 1405, jm: 9, jd: 4 });
  assert.deepEqual(jalaliToGregorian(1405, 9, 4), { gy: 2026, gm: 11, gd: 25 });
  assert.equal(jalaliToDateKey(1405, 9, 4), '2026-11-25');
  assert.deepEqual(dateKeyToJalali('2026-11-25'), { jy: 1405, jm: 9, jd: 4 });

  const azarGrid = buildJalaliMonthGrid(1405, 9);
  assert.equal(azarGrid.cells.length, 30);
  const studentDay = azarGrid.cells.find((c) => c.jd === 16);
  const yalda = azarGrid.cells.find((c) => c.jd === 30);
  assert.equal(studentDay?.occasions.some((o) => o.tag === 'student'), true);
  assert.equal(yalda?.occasions.some((o) => o.titleFa.includes('یلدا')), true);
});

test('reminderCopy formats playful, motivating, and calm reminder alerts cleanly', () => {
  const playfulFa = buildPlayfulReminderCopy(
    { title: 'مرور لغات', details: '۲۰ لغت جدید', tone: 'playful' },
    'fa'
  );
  assert.equal(playfulFa.title.includes('مرور لغات'), true);
  assert.equal(playfulFa.body.includes('۲۰ لغت جدید'), true);

  const motivatingEn = buildPlayfulReminderCopy(
    { title: 'Calculus Drill', details: '', tone: 'motivating' },
    'en'
  );
  assert.equal(motivatingEn.title.includes('Calculus Drill'), true);
  assert.ok(motivatingEn.body.length > 10);

  const calmFa = buildPlayfulReminderCopy(
    { title: 'نفس عمیق', details: undefined, tone: 'calm' },
    'fa'
  );
  assert.equal(calmFa.title.includes('نفس عمیق'), true);
});

test('typography scales font sizes and binds Persian custom fonts without weight conflict', () => {
  assert.equal(Object.keys(FONT_PRESETS).length, 8);
  assert.equal(Object.keys(FONT_SCALE_PRESETS).length, 4);

  const styled = buildScaledTextStyle({ fontSize: 16, fontWeight: '800', lineHeight: 24 }, 'baloo', 'xl', true);
  assert.equal(styled.fontSize, 20);
  assert.equal(styled.lineHeight, 30);
  assert.equal(styled.fontFamily, 'BalooBhaijaan2_800ExtraBold');
  assert.equal(styled.fontWeight, undefined);

  const compactSys = buildScaledTextStyle({ fontSize: 16, fontWeight: '700' }, 'system', 'sm', true);
  assert.equal(compactSys.fontSize, 14.1);
  assert.equal(compactSys.fontFamily, undefined);
  assert.equal(compactSys.fontWeight, '700');
});

test('updater compares semver, rejects unsafe URLs, and parses GitHub releases', async () => {
  assert.equal(compareSemver('1.0.0', 'v1.2.0') > 0, true);
  assert.equal(compareSemver('1.10.0', '1.2.0') < 0, true);
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);

  assert.equal(isSafeHttpsUrl('https://github.com/user/fox-planner/releases/latest'), true);
  assert.equal(isSafeHttpsUrl('http://github.com/user/fox-planner'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);

  const parsedGh = parseVersionManifest({
    tag_name: 'v1.2.0',
    html_url: 'https://github.com/foxdev/fox-planner/releases/tag/v1.2.0',
    body: 'Added dark charts',
    published_at: '2026-12-01T10:00:00Z',
    assets: [
      {
        name: 'fox-planner-arm64-v8a.apk',
        browser_download_url: 'https://github.com/foxdev/fox-planner/releases/download/v1.2.0/fox-planner-arm64-v8a.apk',
      },
      {
        name: 'fox-planner-universal.apk',
        browser_download_url: 'http://insecure.example.com/app.apk',
      },
    ],
  });
  assert.ok(parsedGh);
  assert.equal(parsedGh.version, '1.2.0');
  assert.ok(parsedGh.apkUrls.arm64?.startsWith('https://'));
  assert.equal(parsedGh.apkUrls.universal, undefined);

  const mockFetch = (async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      version: '1.1.0',
      downloadPageUrl: 'https://github.com/foxdev/fox-planner/releases/latest',
      apkUrls: { universal: 'https://github.com/foxdev/fox-planner/releases/download/v1.1.0/fox-planner-universal.apk' },
    }),
  })) as unknown as typeof fetch;

  const res = await checkForGitHubUpdate(
    { appVersion: '1.0.0', versionCode: 1, githubOwner: 'foxdev', githubRepo: 'fox-planner' },
    mockFetch
  );
  assert.equal(res.status, 'update_available');
  if (res.status === 'update_available') {
    assert.equal(res.latest.version, '1.1.0');
  }
});

test('withAbiSplits plugin injects conditional ABI split block idempotently', () => {
  const sampleGradle = 'android {\n    namespace "com.foxplanner.app"\n}\n';
  const once = injectAbiSplitsGradle(sampleGradle);
  const twice = injectAbiSplitsGradle(once);
  assert.equal(once.includes('FOX_PLANNER_ABI_SPLITS'), true);
  assert.equal(once.includes('include "armeabi-v7a", "arm64-v8a", "x86_64"'), true);
  assert.equal(once.includes('enable project.hasProperty("splitApks")'), true);
  assert.equal(twice, once);
});

test('rewards engine computes Fox evolution tiers, mood presets, badges, and spaced repetition dates', () => {
  assert.equal(STREAK_FREEZE_COST, 100);
  assert.equal(getFoxRank(0).tier, 1);
  assert.equal(getFoxRank(60).tier, 2);
  assert.equal(getFoxRank(250).tier, 3);
  assert.equal(getFoxRank(600).tier, 5);
  assert.equal(getFoxRank(2100).tier, 8);

  assert.equal(getMoodPomodoroRecommendation(1).focusMinutes, 15);
  assert.equal(getMoodPomodoroRecommendation(3).focusMinutes, 25);
  assert.equal(getMoodPomodoroRecommendation(5).focusMinutes, 50);

  const sr = buildSpacedRepetitionDates('2026-11-30');
  assert.deepEqual(
    sr.map((x) => x.offsetDays),
    [1, 3, 7, 30]
  );
  assert.equal(sr[0].dateKey, '2026-12-01');
  assert.equal(sr[3].dateKey, '2026-12-30');

  const seed = buildSeedState();
  const snap = computeProgressSnapshot(seed.sessions, seed.tasks, '2026-11-30');
  const badges = evaluateBadges(seed, snap);
  assert.equal(badges.length, 14);
  assert.equal(badges.every((b) => !b.unlocked), true);
});

test('flashcards engine extracts highlights/headings and timeline parses Persian & ASCII times', () => {
  const subjects: Subject[] = [
    { id: 's1', nameFa: 'فیزیک', nameEn: 'Physics', color: '#6AB8EA', icon: 'book' },
  ];
  const notes: NoteItem[] = [
    {
      id: 'n1',
      title: 'قوانین نیوتن',
      subjectId: 's1',
      tags: ['فصل۲'],
      pinned: false,
      createdAt: 1,
      updatedAt: 1,
      blocks: [
        { id: 'b1', type: 'heading', content: 'قانون دوم' },
        { id: 'b2', type: 'text', content: 'F = m * a' },
        { id: 'b3', type: 'highlight', content: 'شتاب با نیرو نسبت مستقیم دارد' },
      ],
    },
  ];
  const cards = extractFlashcardsFromNotes(notes, subjects);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].sourceKind, 'heading_pair');
  assert.equal(cards[1].sourceKind, 'highlight');

  assert.equal(parseTimeLabelToMinutes('14:30'), 870);
  assert.equal(parseTimeLabelToMinutes('۱۶:۴۵'), 1005);
  assert.equal(parseTimeLabelToMinutes('invalid'), null);
});

test('deep analytics computes Day vs Night chronotype, 24h slots, and weekday totals', () => {
  const morningTs = new Date(2026, 10, 28, 8, 30).getTime(); // Sat 08:30
  const nightTs = new Date(2026, 10, 28, 23, 15).getTime(); // Sat 23:15
  const sessions: StudySession[] = [
    { id: 's1', dateKey: '2026-11-28', subjectId: 'math', phase: 'focus', durationMinutes: 25, completedAt: morningTs },
    { id: 's2', dateKey: '2026-11-28', subjectId: 'math', phase: 'focus', durationMinutes: 50, completedAt: nightTs },
  ];
  const profile = buildTimeOfDayProfile(sessions);
  assert.equal(profile.dayMinutes, 25);
  assert.equal(profile.nightMinutes, 50);
  assert.equal(profile.peakBucketId, 'night');

  const hourly = buildHourlyDistribution(sessions);
  assert.equal(hourly.length, 8);
  assert.equal(hourly[2].minutes, 25); // 6-9
  assert.equal(hourly[7].minutes, 50); // 21-24

  const weekdays = buildWeekdayDistribution(sessions);
  assert.equal(weekdays.length, 7);
  assert.equal(weekdays[0].minutes, 75); // Saturday
});

test('Pni AI enforces free daily quota and unlocks unlimited mode with personal API key', () => {
  const seed = buildSeedState();
  const q0 = getAiQuotaStatus(seed.aiConfig, '2026-11-30');
  assert.equal(q0.mode, 'free_proxy');
  assert.equal(q0.remaining, FREE_DAILY_AI_LIMIT);
  assert.equal(q0.isExhausted, false);

  const qExhausted = getAiQuotaStatus(
    { ...seed.aiConfig, freeUsageDateKey: '2026-11-30', freeUsedToday: 10 },
    '2026-11-30'
  );
  assert.equal(qExhausted.isExhausted, true);
  assert.equal(qExhausted.remaining, 0);

  const qNextDay = getAiQuotaStatus(
    { ...seed.aiConfig, freeUsageDateKey: '2026-11-29', freeUsedToday: 10 },
    '2026-11-30'
  );
  assert.equal(qNextDay.isExhausted, false);
  assert.equal(qNextDay.remaining, 10);

  const qByok = getAiQuotaStatus(
    { ...seed.aiConfig, mode: 'byok', userApiKey: 'test-personal-api-key-fixture-1234' },
    '2026-11-30'
  );
  assert.equal(qByok.mode, 'byok');
  assert.equal(qByok.isExhausted, false);

  const ctx = buildPniStudyContext(seed, '2026-11-30');
  assert.equal(ctx.includes('Pending tasks today'), true);
});

test('textTones transforms static & dynamic Persian UI strings idempotently without touching user text or English', () => {
  // Static exact mapping
  assert.equal(
    applyTextTone('آماده‌ی یه مطالعه هوشمندانه هستی؟', 'roast', 'fa'),
    'خب، آماده‌ای بالاخره یه غلطی برای درس‌هات بکنی یا هنوز اومدی فقط صفحه رو دید بزنی؟'
  );
  // Standard mode keeps original
  assert.equal(
    applyTextTone('آماده‌ی یه مطالعه هوشمندانه هستی؟', 'standard', 'fa'),
    'آماده‌ی یه مطالعه هوشمندانه هستی؟'
  );
  // English mode never alters text
  assert.equal(applyTextTone('پلنر', 'roast', 'en'), 'پلنر');
  // User-entered arbitrary task titles remain untouched
  assert.equal(applyTextTone('حل تمرین فصل ۴ فیزیک', 'roast', 'fa'), 'حل تمرین فصل ۴ فیزیک');
  // Dynamic pattern rule + idempotency
  const once = applyTextTone('۲۵ دقیقه', 'roast', 'fa');
  assert.equal(once, '۲۵ دقیقه تمرکز');
  assert.equal(applyTextTone(once, 'roast', 'fa'), once);

  const dynOnce = applyTextTone('مناسبت تقویم: روز دانشجو', 'roast', 'fa');
  assert.equal(dynOnce, 'مناسبت تقویم: روز دانشجو؛ کار از حرف گذشته، بجنب!');
  assert.equal(applyTextTone(dynOnce, 'roast', 'fa'), dynOnce);

  // Reminder copy in roast mode
  const roastRem = buildPlayfulReminderCopy(
    { title: 'مرور ریاضی', details: 'صفحه ۱۰', tone: 'playful' },
    'fa',
    'roast'
  );
  assert.equal(roastRem.title.includes('وقتشه بجنبی'), true);
  assert.equal(roastRem.body.includes('قهوه بعداً'), true);

  // Deep dictionary mapping
  const mapped = applyTextToneDeep({ a: 'پلنر', nested: { b: 'شروع' } }, 'roast', 'fa');
  assert.equal(mapped.a, 'میز فرماندهی کارها');
  assert.equal(mapped.nested.b, 'بزن بریم!');
});

test('buildGeminiModelCandidates prioritizes custom model and deduplicates fallback chain', () => {
  const def = buildGeminiModelCandidates('');
  assert.equal(def[0], 'gemini-flash-latest');
  assert.equal(def.includes('gemini-3.8-flash'), true);
  assert.equal(def.includes('gemini-4-hydrogen'), true);

  const custom = buildGeminiModelCandidates('models/gemini-4-hydrogen');
  assert.equal(custom[0], 'gemini-4-hydrogen');
  assert.equal(custom.filter((m) => m === 'gemini-4-hydrogen').length, 1);
});

test('isStaleCachedApkFile detects old cached installers and keeps newer pending versions', () => {
  assert.equal(RELEASE_CONFIG.appVersion, '2.4.2');
  assert.equal(RELEASE_CONFIG.versionCode, 242);
  assert.equal(isStaleCachedApkFile('fox-planner-2.4.1.apk', '2.4.2'), true);
  assert.equal(isStaleCachedApkFile('fox-planner-2.4.2.apk', '2.4.2'), true);
  assert.equal(isStaleCachedApkFile('fox-planner-2.5.0.apk', '2.4.2'), false);
  assert.equal(isStaleCachedApkFile('user-backup.json', '2.4.2'), false);
});

