import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export type MoodScore = 1 | 2 | 3 | 4 | 5;

interface FoxMoodBadgeProps {
  score: MoodScore;
  size?: number;
  active?: boolean;
}

const MOOD_PALETTES: Record<MoodScore, { bg1: string; bg2: string; face: string; glow: string }> = {
  1: { bg1: '#EF4444', bg2: '#B91C1C', face: '#FFF1F2', glow: 'rgba(239, 68, 68, 0.25)' },
  2: { bg1: '#F59E0B', bg2: '#D97706', face: '#FFFBEB', glow: 'rgba(245, 158, 11, 0.25)' },
  3: { bg1: '#38BDF8', bg2: '#0284C7', face: '#F0F9FF', glow: 'rgba(56, 189, 248, 0.25)' },
  4: { bg1: '#FB923C', bg2: '#EA580C', face: '#FFF7ED', glow: 'rgba(251, 146, 60, 0.28)' },
  5: { bg1: '#10B981', bg2: '#059669', face: '#ECFDF5', glow: 'rgba(16, 185, 129, 0.30)' },
};

/** Custom animated vector mood icon replacing inconsistent OS emojis across web & mobile. */
export function FoxMoodBadge({ score, size = 34, active = false }: FoxMoodBadgeProps) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      pulse.setValue(1);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.09,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [active, pulse]);

  const palette = MOOD_PALETTES[score] ?? MOOD_PALETTES[3];
  const gradId = `moodGrad_${score}_${size}`;

  return (
    <Animated.View style={{ transform: [{ scale: pulse }], width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={palette.bg1} />
            <Stop offset="100%" stopColor={palette.bg2} />
          </LinearGradient>
        </Defs>

        {/* Soft outer glow */}
        <Circle cx="32" cy="32" r="30" fill={palette.glow} />
        {/* Main orb */}
        <Circle cx="32" cy="32" r="24" fill={`url(#${gradId})`} />
        {/* Gloss highlight */}
        <Path
          d="M18 20 C22 13, 34 11, 44 15"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity={0.35}
          fill="none"
        />

        {/* Eyes & Mouth per mood score */}
        {score === 1 ? (
          <>
            {/* Tired / drained eyes */}
            <Path d="M20 29 L27 32 M27 29 L20 32" stroke={palette.face} strokeWidth="2.8" strokeLinecap="round" />
            <Path d="M37 29 L44 32 M44 29 L37 32" stroke={palette.face} strokeWidth="2.8" strokeLinecap="round" />
            <Path d="M24 44 Q32 37 40 44" stroke={palette.face} strokeWidth="3" strokeLinecap="round" fill="none" />
          </>
        ) : score === 2 ? (
          <>
            {/* Low / slightly uneasy */}
            <Circle cx="24" cy="29" r="3.2" fill={palette.face} />
            <Circle cx="40" cy="29" r="3.2" fill={palette.face} />
            <Path d="M24 43 Q32 39 40 42" stroke={palette.face} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          </>
        ) : score === 3 ? (
          <>
            {/* Calm & steady */}
            <Circle cx="24" cy="29" r="3.3" fill={palette.face} />
            <Circle cx="40" cy="29" r="3.3" fill={palette.face} />
            <Path d="M24 40 Q32 45 40 40" stroke={palette.face} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          </>
        ) : score === 4 ? (
          <>
            {/* Happy & motivated */}
            <Path d="M20 30 Q24 24 28 30" stroke={palette.face} strokeWidth="3" strokeLinecap="round" fill="none" />
            <Path d="M36 30 Q40 24 44 30" stroke={palette.face} strokeWidth="3" strokeLinecap="round" fill="none" />
            <Path d="M22 39 Q32 48 42 39" stroke={palette.face} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            {/* Supercharged star eyes */}
            <Path
              d="M23 23 L24.6 27.2 L29 27.6 L25.6 30.5 L26.7 34.8 L23 32.4 L19.3 34.8 L20.4 30.5 L17 27.6 L21.4 27.2 Z"
              fill={palette.face}
            />
            <Path
              d="M41 23 L42.6 27.2 L47 27.6 L43.6 30.5 L44.7 34.8 L41 32.4 L37.3 34.8 L38.4 30.5 L35 27.6 L39.4 27.2 Z"
              fill={palette.face}
            />
            <Path d="M22 39 Q32 50 42 39" stroke={palette.face} strokeWidth="3.4" strokeLinecap="round" fill="none" />
          </>
        )}
      </Svg>
    </Animated.View>
  );
}
