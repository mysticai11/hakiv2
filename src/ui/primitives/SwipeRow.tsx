import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '../../theme/ThemeProvider';
import { CheckIcon, TrashIcon } from '../icons/HakiIcons';

export interface SwipeRowProps {
  readonly enabled?: boolean;
  readonly onSwipeRightLog?: () => void;
  readonly onSwipeLeftDelete?: () => void;
  readonly onDelete?: () => void;
  /** Optional surface background override (defaults to borderless `bg.canvas`). */
  readonly foregroundColor?: string;
  readonly children: React.ReactNode;
}

const DISTANCE_THRESHOLD = 72;
const VELOCITY_THRESHOLD = 620;
const MAX_TRANSLATE = 100;

/**
 * Opaque Rigid SwipeRow (HAKI 2026 — Gesture Handler 3 + Reanimated 4):
 * - Horizontal swipe (`72 dp` threshold) reveals matte `semantic.danger` trash well on left swipe
 *   and subtle `accent.emberTint` log cue on right swipe.
 * - Uses `scheduleOnRN` strictly on `onEnd` (never per-frame `onUpdate`).
 */
export function SwipeRow({
  enabled = true,
  onSwipeRightLog,
  onSwipeLeftDelete,
  onDelete,
  foregroundColor,
  children,
}: SwipeRowProps): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const translateX = useSharedValue(0);
  const deleteHandler = onSwipeLeftDelete ?? onDelete;
  const allowRight = Boolean(onSwipeRightLog);

  const pan = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-16, 16])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      const minX = deleteHandler ? -MAX_TRANSLATE : 0;
      const maxX = allowRight ? MAX_TRANSLATE : 0;
      const clamped = Math.max(minX, Math.min(maxX, e.translationX));
      translateX.set(clamped);
    })
    .onEnd((e) => {
      const tx = e.translationX;
      const vx = e.velocityX;

      if (
        onSwipeRightLog &&
        (tx >= DISTANCE_THRESHOLD || (tx > 24 && vx >= VELOCITY_THRESHOLD))
      ) {
        scheduleOnRN(onSwipeRightLog);
      } else if (
        deleteHandler &&
        (tx <= -DISTANCE_THRESHOLD || (tx < -24 && vx <= -VELOCITY_THRESHOLD))
      ) {
        scheduleOnRN(deleteHandler);
      }

      if (reducedMotion) {
        translateX.set(0);
      } else {
        translateX.set(
          withSpring(0, {
            duration: tokens.motion.spring.spatial.duration,
            dampingRatio: tokens.motion.spring.spatial.dampingRatio,
            overshootClamping: tokens.motion.spring.spatial.overshootClamping,
          })
        );
      }
    });

  const fgStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const leftCueStyle = useAnimatedStyle(() => ({
    opacity: translateX.get() > 8 ? 1 : 0,
  }));

  const rightCueStyle = useAnimatedStyle(() => ({
    opacity: translateX.get() < -8 ? 1 : 0,
  }));

  return (
    <View style={styles.container}>
      <View style={styles.underlay}>
        <Animated.View
          style={[
            styles.actionSide,
            styles.leftAction,
            { backgroundColor: tokens.color.accent.emberTint },
            leftCueStyle,
          ]}
        >
          <View style={styles.cueInner}>
            <CheckIcon size={16} color={tokens.color.accent.ember} />
            <Text style={[styles.actionText, { color: tokens.color.accent.ember }]}>
              Log
            </Text>
          </View>
        </Animated.View>

        <Animated.View
          style={[
            styles.actionSide,
            styles.rightAction,
            { backgroundColor: tokens.color.semantic.danger },
            rightCueStyle,
          ]}
        >
          <View style={styles.cueInner}>
            <TrashIcon size={16} color={tokens.color.control.destructiveInk} />
            <Text
              style={[
                styles.actionText,
                { color: tokens.color.control.destructiveInk },
              ]}
            >
              Delete
            </Text>
          </View>
        </Animated.View>
      </View>

      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            styles.foreground,
            { backgroundColor: foregroundColor ?? tokens.color.bg.canvas },
            fgStyle,
          ]}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
  },
  underlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    pointerEvents: 'none',
  },
  actionSide: {
    height: '100%',
    minWidth: 92,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  leftAction: {
    alignItems: 'flex-start',
  },
  rightAction: {
    alignItems: 'flex-end',
  },
  cueInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
    includeFontPadding: false,
  },
  foreground: {
    width: '100%',
  },
});
