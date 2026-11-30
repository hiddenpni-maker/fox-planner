import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './FoxText';
import { FoxMascot } from './FoxMascot';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { localizeDigits } from '../i18n/translations';
import { useFoxStore } from '../store/FoxStoreContext';
import type { FlashcardItem } from '../utils/flashcards';
import { getFoxRank } from '../utils/rewards';

interface FlashcardsModalProps {
  visible: boolean;
  cards: FlashcardItem[];
  onClose: () => void;
}

/** Interactive Active Recall Flashcards deck automatically generated from study notes. */
export function FlashcardsModal({ visible, cards, onClose }: FlashcardsModalProps) {
  const { state, theme, isRTL, rewardFlashcardSession } = useFoxStore();
  const { modalMaxWidth } = useResponsiveLayout();
  const lang = state.language;
  const foxRank = getFoxRank(state.foxPoints);

  const [queue, setQueue] = useState<FlashcardItem[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [masteredCount, setMasteredCount] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (visible) {
      setQueue(cards);
      setFlipped(false);
      setMasteredCount(0);
      setFinished(false);
    }
  }, [visible, cards]);

  if (!visible) return null;

  const current = queue[0];
  const totalCount = Math.max(1, cards.length);
  const progressPct = Math.min(100, Math.round((masteredCount / totalCount) * 100));

  const handleMastered = () => {
    const nextQueue = queue.slice(1);
    const nextMastered = masteredCount + 1;
    setMasteredCount(nextMastered);
    setFlipped(false);
    if (nextQueue.length === 0) {
      setQueue([]);
      setFinished(true);
      rewardFlashcardSession(nextMastered);
    } else {
      setQueue(nextQueue);
    }
  };

  const handleReviewAgain = () => {
    if (!current) return;
    setFlipped(false);
    setQueue((prev) => [...prev.slice(1), current]);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              maxWidth: Math.min(modalMaxWidth + 60, 560),
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={[styles.headerTitleCluster, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name="albums-outline" size={20} color={theme.primary} />
              <Text style={{ color: theme.text, fontSize: 16, fontWeight: '900' }}>
                {lang === 'fa' ? 'فلش‌کارت مرور هوشمند' : 'Active Recall Flashcards'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {cards.length === 0 ? (
            <View style={styles.centerBox}>
              <FoxMascot mood="study" size={78} theme={theme} level={foxRank.tier} animated />
              <Text style={{ color: theme.text, fontSize: 15, fontWeight: '900', marginTop: 12, textAlign: 'center' }}>
                {lang === 'fa' ? 'هنوز نکته کلیدی یا تیترِ جزوه‌ای نداری!' : 'No flashcards extracted yet!'}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12.5, marginTop: 6, textAlign: 'center', lineHeight: 20 }}>
                {lang === 'fa'
                  ? 'داخل هر نوت یک بلوک «نکته کلیدی» یا «تیتر + متن» اضافه کن تا فاکس خودکار برات فلش‌کارت بسازه.'
                  : 'Add a Highlight block or Heading + Text pair inside any note to auto-generate flashcards.'}
              </Text>
              <TouchableOpacity onPress={onClose} style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 16 }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                  {lang === 'fa' ? 'متوجه شدم' : 'Got it'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : finished ? (
            <View style={styles.centerBox}>
              <FoxMascot mood="celebrate" size={92} theme={theme} level={foxRank.tier} animated />
              <Text style={{ color: theme.success, fontSize: 18, fontWeight: '900', marginTop: 12 }}>
                {lang === 'fa' ? 'مرور کامل شد! (+۲۰ XP)' : 'Deck Mastered! (+20 XP)'}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 6, textAlign: 'center' }}>
                {lang === 'fa'
                  ? `همه‌ی ${localizeDigits(cards.length, 'fa')} فلش‌کارت رو با موفقیت مرور کردی.`
                  : `You reviewed all ${cards.length} flashcards cleanly.`}
              </Text>
              <TouchableOpacity onPress={onClose} style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 18 }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>
                  {lang === 'fa' ? 'بازگشت به نوت‌ها' : 'Back to Notes'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : current ? (
            <>
              {/* Progress Bar */}
              <View style={[styles.progressMeta, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
                  {lang === 'fa'
                    ? `تسلط: ${localizeDigits(masteredCount, 'fa')} از ${localizeDigits(cards.length, 'fa')}`
                    : `Mastered: ${masteredCount} / ${cards.length}`}
                </Text>
                <View style={[styles.subjectChip, { backgroundColor: `${current.subjectColor}24` }]}>
                  <Text style={{ color: current.subjectColor, fontSize: 11, fontWeight: '800' }}>
                    {lang === 'fa' ? current.subjectNameFa : current.subjectNameEn}
                  </Text>
                </View>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: theme.surfaceMuted }]}>
                <View style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: theme.primary }]} />
              </View>

              {/* Interactive Flip Card */}
              <TouchableOpacity
                onPress={() => setFlipped((f) => !f)}
                activeOpacity={0.9}
                style={[
                  styles.flashcard,
                  {
                    backgroundColor: flipped ? theme.primarySoft : theme.surfaceElevated,
                    borderColor: flipped ? theme.primary : theme.border,
                  },
                ]}
              >
                <View style={[styles.cardSideBadge, { backgroundColor: theme.surface }]}>
                  <Ionicons name={flipped ? 'bulb-outline' : 'help-circle-outline'} size={14} color={theme.primary} />
                  <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '900' }}>
                    {flipped
                      ? lang === 'fa'
                        ? 'پاسخ / نکته کلیدی'
                        : 'Answer / Key Takeaway'
                      : lang === 'fa'
                      ? 'سوال / موضوع (برای دیدن پاسخ لمس کن)'
                      : 'Prompt (Tap to reveal)'}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.cardMainText,
                    { color: theme.text, textAlign: 'center' },
                  ]}
                >
                  {flipped ? current.back : current.front}
                </Text>
              </TouchableOpacity>

              {/* Action Buttons */}
              {!flipped ? (
                <TouchableOpacity
                  onPress={() => setFlipped(true)}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                >
                  <Ionicons name="eye-outline" size={18} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 14 }}>
                    {lang === 'fa' ? 'نمایش پاسخ' : 'Reveal Answer'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={[styles.rateRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <TouchableOpacity
                    onPress={handleMastered}
                    style={[styles.rateBtn, { backgroundColor: theme.success }]}
                  >
                    <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13 }}>
                      {lang === 'fa' ? 'بلد بودم!' : 'Got It!'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleReviewAgain}
                    style={[styles.rateBtn, { backgroundColor: theme.surfaceElevated, borderWidth: 1, borderColor: theme.warning }]}
                  >
                    <Ionicons name="refresh-outline" size={18} color={theme.warning} />
                    <Text style={{ color: theme.warning, fontWeight: '900', fontSize: 13 }}>
                      {lang === 'fa' ? 'مرور مجدد' : 'Review Again'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  dialog: {
    width: '100%',
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
  },
  header: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTitleCluster: { alignItems: 'center', gap: 8 },
  centerBox: { alignItems: 'center', paddingVertical: 18 },
  progressMeta: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  subjectChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  progressTrack: { height: 7, borderRadius: 4, overflow: 'hidden', marginBottom: 16 },
  progressFill: { height: '100%', borderRadius: 4 },
  flashcard: {
    minHeight: 200,
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    gap: 16,
  },
  cardSideBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
  },
  cardMainText: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 26,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 22,
    borderRadius: 15,
  },
  rateRow: { gap: 10 },
  rateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 15,
  },
});
