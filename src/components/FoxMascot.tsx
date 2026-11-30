import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Circle, Ellipse, Path, Polygon, Rect } from 'react-native-svg';
import type { FoxTheme } from '../theme/tokens';
import type { FoxEvolutionTier } from '../utils/rewards';

export type FoxMood = 'focus' | 'rest' | 'celebrate' | 'study' | 'calm' | 'shield';

interface FoxMascotProps {
  mood: FoxMood;
  size?: number;
  theme: FoxTheme;
  /** Fox evolution tier (1..8) */
  level?: FoxEvolutionTier;
  /** Enables gentle floating motion-graphic animation */
  animated?: boolean;
}

/** Custom expressive SVG Fox mascot with 8 progressive evolution tiers and gentle motion. */
export function FoxMascot({ mood, size = 76, theme, level = 1, animated = false }: FoxMascotProps) {
  const isResting = mood === 'rest' || mood === 'calm';
  const isHappy = mood === 'celebrate';
  const isFocus = mood === 'focus' || mood === 'study';
  const showGlasses = isFocus || level >= 2;

  const floatY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animated) {
      floatY.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatY, {
          toValue: -4,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatY, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animated, floatY]);

  const crownFill =
    level >= 8 ? '#F59E0B' : level === 7 ? '#10B981' : '#EC4899';
  const crownStroke =
    level >= 8 ? '#FEF08A' : level === 7 ? '#A7F3D0' : '#FBCFE8';

  const svgNode = (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      {/* Tier 8 Mythic Outer Ring */}
      {level >= 8 && (
        <Circle
          cx="60"
          cy="62"
          r="58"
          stroke="#F59E0B"
          strokeWidth="2"
          strokeDasharray="3 5"
          fill="none"
          opacity={0.75}
        />
      )}

      {/* Tier 5+ Shimmer Aura Ring */}
      {level >= 5 && (
        <Circle
          cx="60"
          cy="62"
          r="55"
          stroke={level >= 8 ? '#FDE047' : level === 7 ? '#10B981' : level === 6 ? '#EC4899' : theme.primary}
          strokeWidth={level >= 6 ? '2.2' : '1.6'}
          strokeDasharray={level >= 6 ? '6 4' : '4 4'}
          fill="none"
          opacity={0.75}
        />
      )}

      {/* Ambient aura */}
      <Circle
        cx="60"
        cy="62"
        r="50"
        fill={mood === 'shield' ? theme.infoSoft : isResting ? theme.successSoft : theme.primarySoft}
      />

      {/* Left & Right Outer Ears */}
      <Path d="M26 48 L18 16 L49 32 Z" fill={theme.foxFur} />
      <Path d="M94 48 L102 16 L71 32 Z" fill={theme.foxFur} />
      {/* Inner Ears */}
      <Path d="M28 42 L23 23 L43 34 Z" fill={theme.foxDark} />
      <Path d="M92 42 L97 23 L77 34 Z" fill={theme.foxDark} />

      {/* Head shape */}
      <Path
        d="M22 57 C22 35, 98 35, 98 57 C98 79, 76 97, 60 97 C44 97, 22 79, 22 57 Z"
        fill={theme.foxFur}
      />

      {/* Tier 4 (Silver) & Tier 5 (Gold) Headband */}
      {(level === 4 || level === 5) && (
        <>
          <Path
            d="M28 45 Q60 36 92 45"
            stroke={level === 5 ? '#F59E0B' : '#CBD5E1'}
            strokeWidth="4.5"
            fill="none"
            strokeLinecap="round"
          />
          <Circle
            cx="60"
            cy="40.5"
            r="4"
            fill={level === 5 ? '#FEF08A' : '#F8FAFC'}
            stroke={level === 5 ? '#D97706' : '#64748B'}
            strokeWidth="1.5"
          />
        </>
      )}

      {/* Tier 6 (Ruby), Tier 7 (Emerald), Tier 8 (Royal Gold) Crown */}
      {level >= 6 && (
        <Polygon
          points="42,35 46,18 54,28 60,14 66,28 74,18 78,35"
          fill={crownFill}
          stroke={crownStroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}

      {/* White Cheek Fur */}
      <Path d="M22 61 C24 81, 42 95, 58 96 C49 83, 42 69, 22 61 Z" fill={theme.foxBelly} />
      <Path d="M98 61 C96 81, 78 95, 62 96 C71 83, 78 69, 98 61 Z" fill={theme.foxBelly} />
      {/* Muzzle center */}
      <Ellipse cx="60" cy="80" rx="18" ry="15" fill={theme.foxBelly} />

      {/* Nose */}
      <Ellipse cx="60" cy="77" rx="5.5" ry="4" fill="#1E293B" />
      <Circle cx="58.5" cy="76" r="1.4" fill="#FFFFFF" opacity={0.7} />

      {/* Eyes based on mood */}
      {isResting ? (
        <>
          <Path d="M38 61 Q44 66 50 61" stroke="#1E293B" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          <Path d="M70 61 Q76 66 82 61" stroke="#1E293B" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        </>
      ) : isHappy ? (
        <>
          <Path d="M38 62 Q44 54 50 62" stroke="#1E293B" strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <Path d="M70 62 Q76 54 82 62" stroke="#1E293B" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <Circle cx="44" cy="59" r="5" fill="#1E293B" />
          <Circle cx="76" cy="59" r="5" fill="#1E293B" />
          <Circle cx="42.5" cy="57.2" r="1.8" fill="#FFFFFF" />
          <Circle cx="74.5" cy="57.2" r="1.8" fill="#FFFFFF" />
        </>
      )}

      {/* Study Glasses when focusing, studying, or Tier 2+ */}
      {showGlasses && !isResting && (
        <>
          <Circle
            cx="44"
            cy="59"
            r="9.5"
            stroke={level >= 5 ? '#FDE68A' : '#F8FAFC'}
            strokeWidth="2.3"
            fill="rgba(255,255,255,0.10)"
          />
          <Circle
            cx="76"
            cy="59"
            r="9.5"
            stroke={level >= 5 ? '#FDE68A' : '#F8FAFC'}
            strokeWidth="2.3"
            fill="rgba(255,255,255,0.10)"
          />
          <Path d="M53.5 59 L66.5 59" stroke={level >= 5 ? '#FDE68A' : '#F8FAFC'} strokeWidth="2.3" />
        </>
      )}

      {/* Tier 3+ Right Sparkle */}
      {level >= 3 && (
        <Path
          d="M98 28 L100 33 L105 35 L100 37 L98 42 L96 37 L91 35 L96 33 Z"
          fill={level >= 8 ? '#FDE047' : theme.accent}
        />
      )}

      {/* Tier 7+ Left Twin Sparkle */}
      {level >= 7 && (
        <Path
          d="M22 28 L24 32 L28 34 L24 36 L22 40 L20 36 L16 34 L20 32 Z"
          fill={level >= 8 ? '#F59E0B' : '#34D399'}
        />
      )}

      {/* Smile */}
      {isHappy ? (
        <Path d="M53 85 Q60 92 67 85" stroke="#1E293B" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      ) : (
        <Path d="M55 85 Q60 88 65 85" stroke="#1E293B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      )}

      {/* Security Shield Badge */}
      {mood === 'shield' && (
        <>
          <Path
            d="M86 78 L98 83 L98 94 C98 102 86 107 86 107 C86 107 74 102 74 94 L74 83 Z"
            fill={theme.info}
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <Path d="M81 93 L85 97 L92 89" stroke="#FFFFFF" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </>
      )}

      {/* Warm tea cup icon hint for rest */}
      {mood === 'rest' && (
        <>
          <Rect x="78" y="88" width="18" height="14" rx="4" fill={theme.success} stroke="#FFFFFF" strokeWidth="1.5" />
          <Path d="M84 82 Q83 78 86 75" stroke="#FFFFFF" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <Path d="M90 82 Q89 78 92 75" stroke="#FFFFFF" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </>
      )}
    </Svg>
  );

  if (!animated) return svgNode;

  return <Animated.View style={{ transform: [{ translateY: floatY }] }}>{svgNode}</Animated.View>;
}
