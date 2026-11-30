import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './FoxText';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useFoxStore } from '../store/FoxStoreContext';

export interface CommandItem {
  id: string;
  icon: string;
  titleFa: string;
  titleEn: string;
  shortcut?: string;
  onRun: () => void;
}

interface CommandPaletteModalProps {
  visible: boolean;
  onClose: () => void;
}

/** Quick Command Palette (Ctrl+K / Cmd+K) inspired by Linear & Notion for instant keyboard navigation. */
export function CommandPaletteModal({ visible, onClose }: CommandPaletteModalProps) {
  const {
    state,
    theme,
    isRTL,
    pomodoro,
    setActiveTab,
    setPlannerSection,
    setWellnessSection,
    togglePomodoroRunning,
    setSettingsMenuOpen,
    toggleTheme,
  } = useFoxStore();
  const { modalMaxWidth } = useResponsiveLayout();
  const [query, setQuery] = useState('');
  const lang = state.language;

  const commands: CommandItem[] = useMemo(
    () => [
      {
        id: 'go-planner',
        icon: 'calendar-outline',
        titleFa: 'رفتن به بخش برنامه‌ها (پلنر)',
        titleEn: 'Go to Planner Tasks',
        shortcut: '1',
        onRun: () => {
          setActiveTab('planner');
          setPlannerSection('tasks');
        },
      },
      {
        id: 'go-calendar',
        icon: 'today-outline',
        titleFa: 'باز کردن تقویم شمسی و مناسبت‌ها',
        titleEn: 'Open Jalali Calendar',
        onRun: () => {
          setActiveTab('planner');
          setPlannerSection('calendar');
        },
      },
      {
        id: 'go-reminders',
        icon: 'alarm-outline',
        titleFa: 'مدیریت یادآورهای ساعتی',
        titleEn: 'Open Reminders',
        onRun: () => {
          setActiveTab('planner');
          setPlannerSection('reminders');
        },
      },
      {
        id: 'go-pomodoro',
        icon: 'timer-outline',
        titleFa: 'رفتن به تایمر پومودورو',
        titleEn: 'Go to Pomodoro Timer',
        shortcut: '2',
        onRun: () => setActiveTab('pomodoro'),
      },
      {
        id: 'toggle-pomo',
        icon: pomodoro.isRunning ? 'pause-circle-outline' : 'play-circle-outline',
        titleFa: pomodoro.isRunning ? 'توقف موقت تایمر پومودورو' : 'شروع فوری تایمر پومودورو',
        titleEn: pomodoro.isRunning ? 'Pause Pomodoro Timer' : 'Start Pomodoro Timer',
        shortcut: 'Space',
        onRun: () => togglePomodoroRunning(),
      },
      {
        id: 'go-notes',
        icon: 'journal-outline',
        titleFa: 'رفتن به دفترچه نوت‌ها',
        titleEn: 'Go to Notes',
        shortcut: '3',
        onRun: () => setActiveTab('notes'),
      },
      {
        id: 'go-progress',
        icon: 'bar-chart-outline',
        titleFa: 'مشاهده نمودار پیشرفت و جوایز XP',
        titleEn: 'View Progress & XP Rewards',
        shortcut: '4',
        onRun: () => setActiveTab('progress'),
      },
      {
        id: 'go-wellness',
        icon: 'sparkles-outline',
        titleFa: 'رفتن به آکادمی مطالعه و تنفس آرام',
        titleEn: 'Open Study Academy & Breathing',
        shortcut: '5',
        onRun: () => {
          setActiveTab('wellness');
          setWellnessSection('guides');
        },
      },
      {
        id: 'toggle-theme',
        icon: 'contrast-outline',
        titleFa: 'تغییر سریع تم روشن / تیره',
        titleEn: 'Toggle Light / Dark Theme',
        onRun: () => toggleTheme(),
      },
      {
        id: 'open-settings',
        icon: 'settings-outline',
        titleFa: 'باز کردن تنظیمات، تم‌ها و بکاپ',
        titleEn: 'Open Settings & Themes',
        onRun: () => setSettingsMenuOpen(true),
      },
    ],
    [
      pomodoro.isRunning,
      setActiveTab,
      setPlannerSection,
      setSettingsMenuOpen,
      setWellnessSection,
      togglePomodoroRunning,
      toggleTheme,
    ]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.titleFa.toLowerCase().includes(q) || c.titleEn.toLowerCase().includes(q)
    );
  }, [commands, query]);

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              maxWidth: Math.min(modalMaxWidth + 40, 560),
            },
          ]}
        >
          <View
            style={[
              styles.searchRow,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Ionicons name="search" size={18} color={theme.primary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              autoFocus
              placeholder={
                lang === 'fa' ? 'جستجوی سریع دستور یا صفحه (مثلاً پومودورو، تم، تقویم)...' : 'Type a command or destination...'
              }
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.text, textAlign: isRTL ? 'right' : 'left' }]}
            />
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 6, marginTop: 10 }}>
              {filtered.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => {
                    item.onRun();
                    setQuery('');
                    onClose();
                  }}
                  style={[
                    styles.cmdRow,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <View style={[styles.cmdIcon, { backgroundColor: theme.primarySoft }]}>
                    <Ionicons name={item.icon as never} size={17} color={theme.primary} />
                  </View>
                  <Text style={{ flex: 1, color: theme.text, fontSize: 13, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' }}>
                    {lang === 'fa' ? item.titleFa : item.titleEn}
                  </Text>
                  {item.shortcut ? (
                    <View style={[styles.kbdBadge, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                      <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '800' }}>{item.shortcut}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.74)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
  },
  searchRow: {
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: { flex: 1, fontSize: 13.5, paddingVertical: 2 },
  cmdRow: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  cmdIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbdBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
  },
});
