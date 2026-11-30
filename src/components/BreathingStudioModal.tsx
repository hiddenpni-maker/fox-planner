import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { localizeDigits } from '../i18n/translations';
import type { LanguageCode } from '../types/planner';
import { playBreathingPhaseCue, stopBreathingAudio, type BreathingPhase } from '../utils/breathingAudio';
import { Text } from './FoxText';

export interface BreathingPatternConfig {
  id: 'box' | 'relax478' | 'equal' | 'custom';
  titleFa: string;
  titleEn: string;
  subtitleFa: string;
  subtitleEn: string;
  inhaleSec: number;
  holdFullSec: number;
  exhaleSec: number;
  holdEmptySec: number;
  durationMinutes: number;
}

export const BREATHING_PATTERNS: BreathingPatternConfig[] = [
  {
    id: 'box',
    titleFa: 'جعبه‌ای',
    titleEn: 'Box',
    subtitleFa: 'آرام‌سازی • ۴-۴-۴-۴',
    subtitleEn: 'Relaxation • 4-4-4-4',
    inhaleSec: 4,
    holdFullSec: 4,
    exhaleSec: 4,
    holdEmptySec: 4,
    durationMinutes: 5,
  },
  {
    id: 'relax478',
    titleFa: 'بازدم طولانی',
    titleEn: 'Long Exhale',
    subtitleFa: 'خواب و رهایی • ۴-۷-۸',
    subtitleEn: 'Sleep • 4-7-8',
    inhaleSec: 4,
    holdFullSec: 7,
    exhaleSec: 8,
    holdEmptySec: 0,
    durationMinutes: 5,
  },
  {
    id: 'equal',
    titleFa: 'متعادل',
    titleEn: 'Equal',
    subtitleFa: 'تمرکز عمیق • ۵-۰-۵',
    subtitleEn: 'Focus • 5-0-5',
    inhaleSec: 5,
    holdFullSec: 0,
    exhaleSec: 5,
    holdEmptySec: 0,
    durationMinutes: 5,
  },
];

interface BreathingStudioModalProps {
  visible: boolean;
  pattern: BreathingPatternConfig;
  lang: LanguageCode;
  isRTL: boolean;
  onClose: () => void;
}

interface PhaseStep {
  phase: BreathingPhase;
  seconds: number;
}

/**
 * Full-screen immersive breathing session inspired by Samsung Health / One UI 7:
 * - Deep cosmic-violet glowing backdrop
 * - Silky 60fps 6-petal translucent SVG flower that blooms from cool cyan to lush lavender
 * - Smooth harmonic breathing audio + optional gentle Hold chime
 */
export function BreathingStudioModal({
  visible,
  pattern,
  lang,
  isRTL,
  onClose,
}: BreathingStudioModalProps) {
  const [introActive, setIntroActive] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [holdChimeEnabled, setHoldChimeEnabled] = useState(true);
  const [remainingSessionSec, setRemainingSessionSec] = useState(pattern.durationMinutes * 60);
  const [stepIndex, setStepIndex] = useState(0);
  const [phaseSecLeft, setPhaseSecLeft] = useState(pattern.inhaleSec);

  const bloomAnim = useRef(new Animated.Value(0)).current; // 0 = contracted cyan, 1 = bloomed lavender
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const introOpacity = useRef(new Animated.Value(1)).current;

  const sequence = useMemo<PhaseStep[]>(() => {
    const steps: PhaseStep[] = [];
    if (pattern.inhaleSec > 0) steps.push({ phase: 'inhale', seconds: pattern.inhaleSec });
    if (pattern.holdFullSec > 0) steps.push({ phase: 'holdFull', seconds: pattern.holdFullSec });
    if (pattern.exhaleSec > 0) steps.push({ phase: 'exhale', seconds: pattern.exhaleSec });
    if (pattern.holdEmptySec > 0) steps.push({ phase: 'holdEmpty', seconds: pattern.holdEmptySec });
    return steps.length > 0 ? steps : [{ phase: 'inhale', seconds: 4 }, { phase: 'exhale', seconds: 4 }];
  }, [pattern]);

  const currentStep = sequence[stepIndex % sequence.length];

  // Reset cleanly whenever modal opens
  useEffect(() => {
    if (!visible) {
      stopBreathingAudio();
      return;
    }
    setIntroActive(true);
    setRemainingSessionSec(pattern.durationMinutes * 60);
    setStepIndex(0);
    setPhaseSecLeft(sequence[0].seconds);
    bloomAnim.setValue(0);
    rotateAnim.setValue(0);
    introOpacity.setValue(1);

    const introTimer = setTimeout(() => {
      Animated.timing(introOpacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start(() => {
        setIntroActive(false);
      });
    }, 1800);

    return () => {
      clearTimeout(introTimer);
      stopBreathingAudio();
    };
  }, [visible, pattern, sequence, bloomAnim, rotateAnim, introOpacity]);

  // Continuous slow organic rotation
  useEffect(() => {
    if (!visible || introActive) return;
    const spin = Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 28000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    spin.start();
    return () => spin.stop();
  }, [visible, introActive, rotateAnim]);

  // Animate flower bloom + trigger audio cue at each phase start
  useEffect(() => {
    if (!visible || introActive) return;

    const { phase, seconds } = currentStep;
    if (soundEnabled) {
      playBreathingPhaseCue(phase, seconds, holdChimeEnabled);
    } else {
      stopBreathingAudio();
    }

    if (phase === 'inhale') {
      Animated.timing(bloomAnim, {
        toValue: 1,
        duration: seconds * 1000,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start();
    } else if (phase === 'exhale') {
      Animated.timing(bloomAnim, {
        toValue: 0,
        duration: seconds * 1000,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start();
    }
  }, [visible, introActive, stepIndex, currentStep, soundEnabled, holdChimeEnabled, bloomAnim]);

  // 1-second session & phase tick
  useEffect(() => {
    if (!visible || introActive) return;
    const interval = setInterval(() => {
      setRemainingSessionSec((prev) => {
        if (prev <= 1) {
          stopBreathingAudio();
          onClose();
          return 0;
        }
        return prev - 1;
      });
      setPhaseSecLeft((prev) => {
        if (prev <= 1) {
          setStepIndex((idx) => {
            const nextIdx = (idx + 1) % sequence.length;
            setPhaseSecLeft(sequence[nextIdx].seconds);
            return nextIdx;
          });
          return 1;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [visible, introActive, sequence, onClose]);

  const phaseTitle =
    currentStep.phase === 'inhale'
      ? lang === 'fa'
        ? 'دم عمیق'
        : 'Inhale'
      : currentStep.phase === 'exhale'
      ? lang === 'fa'
        ? 'بازدم آرام'
        : 'Exhale'
      : lang === 'fa'
      ? 'نگه دار'
      : 'Hold';

  const isHold = currentStep.phase === 'holdFull' || currentStep.phase === 'holdEmpty';

  const mins = Math.floor(remainingSessionSec / 60);
  const secs = remainingSessionSec % 60;
  const formattedTimer = `${localizeDigits(mins, lang)}:${localizeDigits(String(secs).padStart(2, '0'), lang)}`;

  const flowerScale = bloomAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.46, 1.12],
  });
  const lavenderOpacity = bloomAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.08, 0.55, 0.96],
  });
  const cyanOpacity = bloomAnim.interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [0.95, 0.45, 0.12],
  });
  const flowerRotate = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const petalAngles = [0, 60, 120, 180, 240, 300];

  const handleClose = () => {
    stopBreathingAudio();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={handleClose}>
      <View style={styles.root}>
        {/* Deep cosmic radial aura */}
        <View style={styles.bgGlowWrap} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
            <Defs>
              <RadialGradient id="cosmicGlow" cx="50%" cy="48%" r="55%">
                <Stop offset="0%" stopColor="#3B2E7E" stopOpacity="0.62" />
                <Stop offset="55%" stopColor="#1B1542" stopOpacity="0.45" />
                <Stop offset="100%" stopColor="#0C091F" stopOpacity="1" />
              </RadialGradient>
            </Defs>
            <Circle cx="200" cy="390" r="380" fill="url(#cosmicGlow)" />
          </Svg>
        </View>

        {/* Top Bar: Sound + Hold Chime toggles */}
        <View style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              onPress={() => setHoldChimeEnabled((v) => !v)}
              style={[
                styles.iconPill,
                { borderColor: holdChimeEnabled ? 'rgba(167,139,250,0.55)' : 'rgba(255,255,255,0.16)' },
              ]}
            >
              <Ionicons
                name={holdChimeEnabled ? 'notifications-outline' : 'notifications-off-outline'}
                size={16}
                color={holdChimeEnabled ? '#C4B5FD' : 'rgba(255,255,255,0.5)'}
              />
              <Text rawTone style={{ color: holdChimeEnabled ? '#E9D5FF' : 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: '700' }}>
                {lang === 'fa' ? (holdChimeEnabled ? 'زنگ مکث روشن' : 'مکث بی‌صدا') : holdChimeEnabled ? 'Hold Chime' : 'Silent Hold'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => {
              setSoundEnabled((prev) => {
                if (prev) stopBreathingAudio();
                return !prev;
              });
            }}
            style={styles.soundBtn}
          >
            <Ionicons
              name={soundEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
              size={22}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>

        {/* Opening gentle intro overlay */}
        {introActive ? (
          <Animated.View style={[styles.introCenter, { opacity: introOpacity }]}>
            <Text rawTone style={styles.introText}>
              {lang === 'fa'
                ? 'آرام بنشین و روی تنفس خود تمرکز کن.'
                : 'Stay still and focus on your breathing.'}
            </Text>
          </Animated.View>
        ) : (
          <View style={styles.sessionBody}>
            {/* Phase Title & Countdown */}
            <View style={styles.phaseHeader}>
              <Text rawTone style={styles.phaseTitle}>
                {phaseTitle}
              </Text>
              <Text rawTone style={[styles.phaseCount, { opacity: isHold ? 0.95 : 0.45 }]}>
                {localizeDigits(phaseSecLeft, lang)}
              </Text>
            </View>

            {/* Silky 60fps 6-Petal Translucent Glowing Flower */}
            <View style={styles.flowerStage}>
              <Animated.View
                style={[
                  styles.flowerContainer,
                  {
                    transform: [{ scale: flowerScale }, { rotate: flowerRotate }],
                  },
                ]}
              >
                {/* Layer 1: Cool Cyan-Aqua contracted glow */}
                <Animated.View style={[styles.petalLayer, { opacity: cyanOpacity }]}>
                  <Svg width={240} height={240} viewBox="0 0 240 240">
                    {petalAngles.map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const cx = 120 + Math.cos(rad) * 34;
                      const cy = 120 + Math.sin(rad) * 34;
                      return (
                        <Circle
                          key={`c-${deg}`}
                          cx={cx}
                          cy={cy}
                          r={56}
                          fill="#60D5F8"
                          fillOpacity={0.34}
                        />
                      );
                    })}
                    <Circle cx={120} cy={120} r={44} fill="#38BDF8" fillOpacity={0.28} />
                  </Svg>
                </Animated.View>

                {/* Layer 2: Lush Lavender-Purple bloomed glow */}
                <Animated.View style={[styles.petalLayer, { opacity: lavenderOpacity }]}>
                  <Svg width={240} height={240} viewBox="0 0 240 240">
                    {petalAngles.map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const cx = 120 + Math.cos(rad) * 42;
                      const cy = 120 + Math.sin(rad) * 42;
                      return (
                        <Circle
                          key={`l-${deg}`}
                          cx={cx}
                          cy={cy}
                          r={62}
                          fill="#B794F4"
                          fillOpacity={0.32}
                        />
                      );
                    })}
                    <Circle cx={120} cy={120} r={52} fill="#C084FC" fillOpacity={0.24} />
                  </Svg>
                </Animated.View>
              </Animated.View>
            </View>

            {/* Footer: Session countdown + End Session pill */}
            <View style={styles.footer}>
              <Text rawTone style={styles.timerText}>
                {formattedTimer}
              </Text>
              <TouchableOpacity onPress={handleClose} activeOpacity={0.85} style={styles.endBtn}>
                <Text rawTone style={styles.endBtnText}>
                  {lang === 'fa' ? 'پایان جلسه' : 'End session'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0C091F',
  },
  bgGlowWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  topBar: {
    paddingTop: 52,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  soundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  introCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  introText: {
    color: '#F3F0FF',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 32,
  },
  sessionBody: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 46,
  },
  phaseHeader: {
    alignItems: 'center',
    gap: 8,
    minHeight: 82,
  },
  phaseTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  phaseCount: {
    color: '#D8B4FE',
    fontSize: 22,
    fontWeight: '700',
  },
  flowerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowerContainer: {
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petalLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    alignItems: 'center',
    gap: 20,
  },
  timerText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 1,
  },
  endBtn: {
    paddingHorizontal: 34,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  endBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
