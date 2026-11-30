import React, { useMemo } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './FoxText';
import { FoxMascot } from './FoxMascot';
import { formatMinutesLabel, localizeDigits } from '../i18n/translations';
import type { FoxTheme } from '../theme/tokens';
import type { LanguageCode, Subject, TaskItem } from '../types/planner';
import { parseTimeLabelToMinutes } from '../utils/flashcards';

interface DailyTimelineViewProps {
  tasks: TaskItem[];
  subjects: Subject[];
  theme: FoxTheme;
  lang: LanguageCode;
  isRTL: boolean;
  onToggleComplete: (taskId: string) => void;
  onStartPomodoro: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onNewTask: () => void;
}

/**
 * Structured-inspired Visual Daily Timeline showing scheduled tasks along a vertical
 * time axis with free-time gap indicators and quick Pomodoro / completion actions.
 */
export function DailyTimelineView({
  tasks,
  subjects,
  theme,
  lang,
  isRTL,
  onToggleComplete,
  onStartPomodoro,
  onEditTask,
  onNewTask,
}: DailyTimelineViewProps) {
  const { scheduled, unscheduled } = useMemo(() => {
    const withTime: Array<{ task: TaskItem; startMin: number; durationMin: number }> = [];
    const noTime: TaskItem[] = [];

    for (const t of tasks) {
      const startMin = parseTimeLabelToMinutes(t.timeLabel);
      if (startMin !== null) {
        withTime.push({
          task: t,
          startMin,
          durationMin: Math.max(25, t.estimatedPomodoros * 25),
        });
      } else {
        noTime.push(t);
      }
    }

    withTime.sort((a, b) => a.startMin - b.startMin);
    return { scheduled: withTime, unscheduled: noTime };
  }, [tasks]);

  const getSubject = (id: string) => subjects.find((s) => s.id === id) ?? subjects[0];

  const formatClock = (mins: number) => {
    const h = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    return localizeDigits(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, lang);
  };

  if (tasks.length === 0) {
    return (
      <View style={[styles.emptyBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <FoxMascot mood="calm" size={72} theme={theme} />
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '800', marginTop: 10 }}>
          {lang === 'fa' ? 'خط زمان امروز خالیه!' : 'Your timeline is open today!'}
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12.5, marginTop: 4, textAlign: 'center' }}>
          {lang === 'fa'
            ? 'یک برنامه با ساعت شروع (مثلاً ۱۶:۰۰) ثبت کن تا روی خط زمان روزانه چیده بشه.'
            : 'Add a task with a start time (e.g. 16:00) to see your visual daily schedule.'}
        </Text>
        <TouchableOpacity onPress={onNewTask} style={[styles.emptyBtn, { backgroundColor: theme.primary }]}>
          <Ionicons name="add-circle-outline" size={17} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
            {lang === 'fa' ? 'ساخت برنامه زمان‌دار' : 'Add Timed Task'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {scheduled.length > 0 ? (
        <View style={[styles.timelineCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {scheduled.map((entry, idx) => {
            const sub = getSubject(entry.task.subjectId);
            const endMin = entry.startMin + entry.durationMin;
            const prev = idx > 0 ? scheduled[idx - 1] : null;
            const gapMin = prev ? entry.startMin - (prev.startMin + prev.durationMin) : 0;

            return (
              <React.Fragment key={entry.task.id}>
                {gapMin >= 15 ? (
                  <View style={[styles.gapRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <View style={styles.timeCol} />
                    <View style={styles.axisCol}>
                      <View style={[styles.dashedLine, { borderColor: theme.border }]} />
                    </View>
                    <View style={[styles.gapPill, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                      <Ionicons name="cafe-outline" size={13} color={theme.textMuted} />
                      <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                        {lang === 'fa'
                          ? `${formatMinutesLabel(gapMin, 'fa')} وقت آزاد`
                          : `${formatMinutesLabel(gapMin, 'en')} free gap`}
                      </Text>
                    </View>
                  </View>
                ) : null}

                <View style={[styles.nodeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {/* Clock Column */}
                  <View style={styles.timeCol}>
                    <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '900' }}>
                      {formatClock(entry.startMin)}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '600' }}>
                      {formatClock(endMin)}
                    </Text>
                  </View>

                  {/* Vertical Axis & Colored Dot */}
                  <View style={styles.axisCol}>
                    <View
                      style={[
                        styles.axisDot,
                        {
                          backgroundColor: entry.task.completed ? theme.success : sub?.color ?? theme.primary,
                          borderColor: theme.surface,
                        },
                      ]}
                    />
                    {idx < scheduled.length - 1 ? (
                      <View style={[styles.axisLine, { backgroundColor: theme.border }]} />
                    ) : null}
                  </View>

                  {/* Task Block */}
                  <TouchableOpacity
                    onPress={() => onEditTask(entry.task)}
                    activeOpacity={0.85}
                    style={[
                      styles.blockCard,
                      {
                        backgroundColor: theme.surfaceElevated,
                        borderColor: entry.task.completed ? theme.success : `${sub?.color ?? theme.primary}55`,
                        opacity: entry.task.completed ? 0.68 : 1,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => onToggleComplete(entry.task.id)}
                      style={[
                        styles.checkBox,
                        {
                          borderColor: entry.task.completed ? theme.success : sub?.color ?? theme.primary,
                          backgroundColor: entry.task.completed ? theme.success : 'transparent',
                        },
                      ]}
                    >
                      {entry.task.completed ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                    </TouchableOpacity>

                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          color: theme.text,
                          fontSize: 13.5,
                          fontWeight: '800',
                          textDecorationLine: entry.task.completed ? 'line-through' : 'none',
                          textAlign: isRTL ? 'right' : 'left',
                        }}
                      >
                        {entry.task.title}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                        {lang === 'fa' ? sub?.nameFa : sub?.nameEn} • {formatMinutesLabel(entry.durationMin, lang)}
                      </Text>
                    </View>

                    {!entry.task.completed ? (
                      <TouchableOpacity
                        onPress={() => onStartPomodoro(entry.task)}
                        style={[styles.playMini, { backgroundColor: theme.primarySoft }]}
                      >
                        <Ionicons name="play" size={14} color={theme.primary} />
                      </TouchableOpacity>
                    ) : null}
                  </TouchableOpacity>
                </View>
              </React.Fragment>
            );
          })}
        </View>
      ) : null}

      {/* Unscheduled Tasks Box */}
      {unscheduled.length > 0 ? (
        <View style={[styles.unscheduledBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '800', textAlign: isRTL ? 'right' : 'left', marginBottom: 8 }}>
            {lang === 'fa'
              ? `برنامه‌های بدون ساعت مشخص (${localizeDigits(unscheduled.length, 'fa')}) — برای تعیین ساعت لمس کن`
              : `Unscheduled tasks (${unscheduled.length}) — tap to assign a time`}
          </Text>
          <View style={{ gap: 7 }}>
            {unscheduled.map((t) => {
              const sub = getSubject(t.subjectId);
              return (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => onEditTask(t)}
                  style={[
                    styles.unscheduledRow,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <View style={[styles.miniDot, { backgroundColor: sub?.color ?? theme.primary }]} />
                  <Text
                    numberOfLines={1}
                    style={{
                      flex: 1,
                      color: theme.text,
                      fontSize: 13,
                      fontWeight: '700',
                      textDecorationLine: t.completed ? 'line-through' : 'none',
                      textAlign: isRTL ? 'right' : 'left',
                    }}
                  >
                    {t.title}
                  </Text>
                  <Ionicons name="time-outline" size={15} color={theme.primary} />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyBox: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
  },
  timelineCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  nodeRow: {
    alignItems: 'stretch',
    gap: 10,
    minHeight: 68,
  },
  gapRow: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  timeCol: {
    width: 48,
    alignItems: 'center',
    paddingTop: 4,
  },
  axisCol: {
    width: 20,
    alignItems: 'center',
  },
  axisDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    marginTop: 6,
    zIndex: 2,
  },
  axisLine: {
    flex: 1,
    width: 2,
    marginTop: 2,
  },
  dashedLine: {
    height: 24,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
  },
  gapPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  blockCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
    alignItems: 'center',
    gap: 10,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playMini: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unscheduledBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
  },
  unscheduledRow: {
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 13,
    borderWidth: 1,
  },
  miniDot: { width: 8, height: 8, borderRadius: 4 },
});
