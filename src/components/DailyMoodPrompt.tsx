import React, { useMemo, useState } from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './FoxText';
import { FoxMascot } from './FoxMascot';
import { FoxMoodBadge } from './FoxMoodBadge';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { localizeDigits } from '../i18n/translations';
import { useFoxStore } from '../store/FoxStoreContext';
import { toDateKey } from '../utils/dateUtils';
import { getFoxRank } from '../utils/rewards';

export const MOOD_OPTIONS = [
  { score: 1 as const, emoji: '😩', labelFa: 'خسته و کم‌انرژی', labelEn: 'Drained', tipFa: 'امروز با قدم‌های خیلی کوچک و تایمر ۱۵ دقیقه‌ای شروع کن.' },
  { score: 2 as const, emoji: '😕', labelFa: 'کمی کلافه / بی‌حوصله', labelEn: 'Low', tipFa: 'یک نفس ۴-۴-۴-۴ بکش و فقط ۵ دقیقه اول یک تسک سبک را بزن.' },
  { score: 3 as const, emoji: '🙂', labelFa: 'معمولی و آرام', labelEn: 'Calm', tipFa: 'ریتم ۲۵/۵ امروز برایت عالی جواب می‌دهد!' },
  { score: 4 as const, emoji: '😊', labelFa: 'سرحال و باانگیزه', labelEn: 'Good', tipFa: 'زمان طلایی برای حل تسک‌های مهم‌تر پلنرت!' },
  { score: 5 as const, emoji: '🤩', labelFa: 'پرانرژی و آماده‌ی فتح!', labelEn: 'Supercharged', tipFa: 'حالت مطالعه‌ی عمیق ۵۰/۱۰ منتظرته قهرمان!' },
];

interface DailyMoodPromptProps {
  forceOpen?: boolean;
  onForceClose?: () => void;
}

/** Asks the user how they feel on each new calendar day using custom animated SVG mood badges (1-5). */
export function DailyMoodPrompt({ forceOpen = false, onForceClose }: DailyMoodPromptProps) {
  const { hydrated, locked, state, theme, isRTL, submitDailyMood } = useFoxStore();
  const { modalMaxWidth } = useResponsiveLayout();
  const todayKey = toDateKey();
  const alreadyLoggedToday = state.moodLogs.some((m) => m.dateKey === todayKey);

  const [dismissedToday, setDismissedToday] = useState(false);
  const [selectedScore, setSelectedScore] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [note, setNote] = useState('');

  const foxRank = useMemo(() => getFoxRank(state.foxPoints), [state.foxPoints]);

  const shouldShowAuto =
    hydrated && !locked && state.hasCompletedOnboarding && !alreadyLoggedToday && !dismissedToday;
  const visible = forceOpen || shouldShowAuto;

  if (!visible) return null;

  const lang = state.language;
  const selectedOpt = MOOD_OPTIONS.find((m) => m.score === selectedScore) ?? MOOD_OPTIONS[3];

  const close = () => {
    setDismissedToday(true);
    onForceClose?.();
  };

  const handleSave = () => {
    submitDailyMood(selectedOpt.score, selectedOpt.emoji, selectedOpt.labelFa, selectedOpt.labelEn, note);
    setNote('');
    close();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              maxWidth: modalMaxWidth,
            },
          ]}
        >
          <View style={styles.header}>
            <FoxMascot
              mood={selectedScore >= 4 ? 'celebrate' : selectedScore <= 2 ? 'rest' : 'calm'}
              size={80}
              theme={theme}
              level={foxRank.tier}
              animated
            />
            <Text style={[styles.title, { color: theme.text }]}>
              {lang === 'fa' ? 'درود! حال امروزت چطوره؟' : 'Greetings! How do you feel today?'}
            </Text>
            <Text style={[styles.sub, { color: theme.textMuted }]}>
              {lang === 'fa'
                ? 'به حس الانت نمره بده تا پنی تایمر و برنامه‌ات رو با انرژیت هماهنگ کنه'
                : 'Rate your mood & energy so Pni adapts your focus pace'}
            </Text>
          </View>

          <View style={[styles.emojiRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {MOOD_OPTIONS.map((opt) => {
              const active = selectedScore === opt.score;
              return (
                <TouchableOpacity
                  key={opt.score}
                  onPress={() => setSelectedScore(opt.score)}
                  activeOpacity={0.8}
                  style={[
                    styles.emojiBtn,
                    {
                      backgroundColor: active ? theme.primarySoft : theme.surfaceElevated,
                      borderColor: active ? theme.primary : theme.border,
                      transform: [{ scale: active ? 1.06 : 1 }],
                    },
                  ]}
                >
                  <FoxMoodBadge score={opt.score} size={38} active={active} />
                  <Text style={{ color: active ? theme.primary : theme.textMuted, fontSize: 11, fontWeight: '800' }}>
                    {localizeDigits(opt.score, lang)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.feedbackBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={[styles.feedbackTitleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <FoxMoodBadge score={selectedOpt.score} size={22} />
              <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>
                {lang === 'fa' ? selectedOpt.labelFa : selectedOpt.labelEn}
              </Text>
            </View>
            {lang === 'fa' ? (
              <Text style={{ color: theme.textSecondary, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
                {selectedOpt.tipFa}
              </Text>
            ) : null}
          </View>

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={
              lang === 'fa' ? 'یک جمله درباره حال امروزت (اختیاری)...' : 'One short note about today (optional)...'
            }
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                color: theme.text,
                textAlign: isRTL ? 'right' : 'left',
              },
            ]}
          />

          <View style={[styles.footer, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <TouchableOpacity
              onPress={handleSave}
              style={[styles.saveBtn, { backgroundColor: theme.primary, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="sparkles" size={16} color="#FFFFFF" />
              <Text style={styles.saveText}>
                {lang === 'fa' ? 'ثبت حال امروز (+۱۰ امتیاز)' : 'Save Mood (+10 XP)'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={close} style={[styles.skipBtn, { borderColor: theme.border }]}>
              <Text style={{ color: theme.textMuted, fontWeight: '700', fontSize: 13 }}>
                {lang === 'fa' ? 'بعداً' : 'Later'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    borderRadius: 26,
    borderWidth: 1,
    padding: 22,
  },
  header: { alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '900', marginTop: 10, textAlign: 'center' },
  sub: { fontSize: 12.5, marginTop: 4, textAlign: 'center', lineHeight: 19 },
  emojiRow: { justifyContent: 'space-between', gap: 8, marginTop: 18 },
  emojiBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 5,
  },
  feedbackBox: {
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    alignItems: 'center',
  },
  feedbackTitleRow: { alignItems: 'center', gap: 7 },
  input: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  footer: { gap: 10, marginTop: 14 },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
  skipBtn: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
