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

export interface SwipeRowProps {
  readonly enabled?: boolean;
  readonly onSwipeRightLog?: () => void;
  readonly onSwipeLeftDelete?: () => void;
  readonly onDelete?: () => void;
  readonly children: React.ReactNode;
}

const DISTANCE_THRESHOLD = 74;
const VELOCITY_THRESHOLD = 620;
const MAX_TRANSLATE = 104;

/**
 * Opaque Rigid SwipeRow (Gesture Handler 3 + Reanimated 4):
 * - Swipe right to log set (when `onSwipeRightLog` is supplied).
 * - Swipe left to delete (paired with undo banner in logger & body logs).
 * - Uses `scheduleOnRN` strictly on `onEnd` (never per-frame `onUpdate`).
 */
export function SwipeRow({
  enabled = true,
  onSwipeRightLog,
  onSwipeLeftDelete,
  onDelete,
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

      if (onSwipeRightLog && (tx >= DISTANCE_THRESHOLD || (tx > 24 && vx >= VELOCITY_THRESHOLD))) {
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
      <View style={styles.underlay} pointerEvents="none">
        <Animated.View
          style={[
            styles.actionSide,
            styles.leftAction,
            { backgroundColor: tokens.color.accent.emberSoft },
            leftCueStyle,
          ]}
        >
          <Text
            style={[
              styles.actionText,
              { color: tokens.color.accent.ember },
            ]}
          >
            ✓ Log
          </Text>
        </Animated.View>

        <Animated.View
          style={[
            styles.actionSide,
            styles.rightAction,
            { backgroundColor: tokens.color.control.destructiveBg },
            rightCueStyle,
          ]}
        >
          <Text
            style={[
              styles.actionText,
              { color: tokens.color.control.destructiveInk },
            ]}
          >
            Delete
          </Text>
        </Animated.View>
      </View>

      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            styles.foreground,
            { backgroundColor: tokens.color.bg.card },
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
  },
  actionSide: {
    height: '100%',
    minWidth: 88,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  leftAction: {
    alignItems: 'flex-start',
  },
  rightAction: {
    alignItems: 'flex-end',
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  foreground: {
    width: '100%',
  },
});
