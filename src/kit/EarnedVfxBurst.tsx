import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import prSparkDark0 from '../../assets/vfx/pr_spark_dark_0.png';
import prSparkDark1 from '../../assets/vfx/pr_spark_dark_1.png';
import prSparkDark2 from '../../assets/vfx/pr_spark_dark_2.png';
import prSparkDark3 from '../../assets/vfx/pr_spark_dark_3.png';
import prSparkLight0 from '../../assets/vfx/pr_spark_light_0.png';
import prSparkLight1 from '../../assets/vfx/pr_spark_light_1.png';
import prSparkLight2 from '../../assets/vfx/pr_spark_light_2.png';
import prSparkLight3 from '../../assets/vfx/pr_spark_light_3.png';
import { useTheme } from '../theme';

const DARK_FRAMES = [prSparkDark0, prSparkDark1, prSparkDark2, prSparkDark3] as const;
const LIGHT_FRAMES = [prSparkLight0, prSparkLight1, prSparkLight2, prSparkLight3] as const;

export interface EarnedVfxBurstProps {
  /** Incrementing trigger token fires one crisp 4-frame burst (`<= 420 ms`). */
  readonly triggerCount: number;
  /** Render dimension in dp; kept proportional to integer-scaled 288 px source assets. */
  readonly size?: number;
  readonly style?: ViewStyle;
  readonly testID?: string;
}

/**
 * Earned Sakuga / PixelFX celebration micro-burst (`AGENTS.md` §5 & §6).
 * Strictly reserved for genuine milestones (PR, set block completion, session save) inside
 * dedicated non-colliding telemetry slots, and completely disabled under `useReducedMotion()`.
 */
export function EarnedVfxBurst({
  triggerCount,
  size = 48,
  style,
  testID,
}: EarnedVfxBurstProps): React.JSX.Element | null {
  const { mode, motion } = useTheme();
  const reducedMotion = useReducedMotion();
  const [frameIndex, setFrameIndex] = useState<number | null>(null);
  const lastTriggerRef = useRef(triggerCount);

  useEffect(() => {
    if (triggerCount <= lastTriggerRef.current) {
      lastTriggerRef.current = triggerCount;
      return;
    }
    lastTriggerRef.current = triggerCount;
    if (reducedMotion) {
      setFrameIndex(null);
      return;
    }

    setFrameIndex(0);
    const stepMs = motion.durationMs.vfxFrame;
    const timers: Array<ReturnType<typeof setTimeout>> = [
      setTimeout(() => setFrameIndex(1), stepMs),
      setTimeout(() => setFrameIndex(2), stepMs * 2),
      setTimeout(() => setFrameIndex(3), stepMs * 3),
      setTimeout(() => setFrameIndex(null), stepMs * 4),
    ];

    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [triggerCount, reducedMotion, motion.durationMs.vfxFrame]);

  if (frameIndex === null || reducedMotion) {
    return null;
  }

  const frames = mode === 'dark' ? DARK_FRAMES : LIGHT_FRAMES;
  const source = frames[Math.min(frames.length - 1, Math.max(0, frameIndex))];

  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.slot, { width: size, height: size }, style]}
    >
      <Image
        source={source}
        resizeMode="contain"
        style={{ width: size, height: size }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
