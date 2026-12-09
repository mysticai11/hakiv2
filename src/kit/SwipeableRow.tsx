import React, { useEffect, useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Press, haptic, spring } from '../motion';
import { useTheme } from '../theme';

const ACTION_WIDTH = 84;
const SNAP_THRESHOLD = 46;
const REVEAL_DEADZONE = 12;

type CloseListener = (openedId: string | null) => void;
const openRowListeners = new Set<CloseListener>();
let activeOpenId: string | null = null;

function broadcastOpenRow(id: string | null): void {
  activeOpenId = id;
  openRowListeners.forEach((fn) => fn(id));
}

export interface SwipeableRowProps {
  readonly onDelete: () => void;
  readonly deleteLabel?: string;
  readonly disabled?: boolean;
  readonly borderRadius?: number;
  readonly testID?: string;
  readonly deleteTestID?: string;
  readonly children: React.ReactNode;
}

/**
 * Scroll-safe SwipeableRow matching `<REF>/src/web/motion/SwipeableRow.tsx`:
 * - Crimson delete tray remains strictly `opacity: 0` and `pointerEvents="none"` until horizontal
 *   left-drag crosses `-12dp` deadzone (zero ghost "Delete" text at rest).
 * - Horizontal axis lock (`.activeOffsetX([-10, 10]).failOffsetY([-12, 12])`) guarantees vertical
 *   scrolling always wins.
 * - Automatically closes previously opened sibling rows.
 */
export function SwipeableRow({
  onDelete,
  deleteLabel = 'Delete',
  disabled = false,
  borderRadius = 16,
  testID,
  deleteTestID,
  children,
}: SwipeableRowProps): React.JSX.Element {
  const { palette, fonts } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const rowId = useId();
  const [isOpen, setIsOpen] = useState(false);

  const tx = useSharedValue(0);
  const startX = useSharedValue(0);
  const crossedThreshold = useSharedValue(0);

  useEffect(() => {
    const listener: CloseListener = (openedId) => {
      if (openedId !== rowId) {
        setIsOpen(false);
        tx.value = reducedMotion ? 0 : withSpring(0, spring.settle);
      }
    };
    openRowListeners.add(listener);
    return () => {
      openRowListeners.delete(listener);
      if (activeOpenId === rowId) {
        activeOpenId = null;
      }
    };
  }, [rowId, tx, reducedMotion]);

  const setOpenedState = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      broadcastOpenRow(rowId);
    } else if (activeOpenId === rowId) {
      broadcastOpenRow(null);
    }
  };

  const notifyTick = () => {
    haptic.tick();
  };

  const pan = Gesture.Pan()
    .enabled(!disabled)
    .activeOffsetX([-10, 10])
    .failOffsetY([-12, 12])
    .onBegin(() => {
      'worklet';
      startX.value = tx.value;
      crossedThreshold.value = tx.value <= -SNAP_THRESHOLD ? 1 : 0;
    })
    .onUpdate((e) => {
      'worklet';
      const raw = startX.value + e.translationX;
      let next = raw;
      if (raw > 0) {
        next = raw / (1 + Math.abs(raw) / 18);
      } else if (raw < -ACTION_WIDTH) {
        const over = raw + ACTION_WIDTH;
        next = -ACTION_WIDTH + over / (1 + Math.abs(over) / 34);
      }
      tx.value = next;
      const past = next <= -SNAP_THRESHOLD ? 1 : 0;
      if (past !== crossedThreshold.value) {
        crossedThreshold.value = past;
        scheduleOnRN(notifyTick);
      }
    })
    .onEnd((e) => {
      'worklet';
      const projected = tx.value + e.velocityX * 0.08;
      if (projected <= -SNAP_THRESHOLD) {
        tx.value = reducedMotion ? -ACTION_WIDTH : withSpring(-ACTION_WIDTH, spring.settle);
        scheduleOnRN(setOpenedState, true);
      } else {
        tx.value = reducedMotion ? 0 : withSpring(0, spring.settle);
        scheduleOnRN(setOpenedState, false);
      }
    });

  const foregroundStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }],
  }));

  const trayStyle = useAnimatedStyle(() => {
    const op = interpolate(tx.value, [-36, -REVEAL_DEADZONE, 0], [1, 0, 0], 'clamp');
    return { opacity: op };
  });

  const handleConfirmDelete = () => {
    haptic.medium();
    setOpenedState(false);
    tx.value = reducedMotion ? 0 : withSpring(0, spring.settle);
    onDelete();
  };

  return (
    <View testID={testID} style={[styles.root, { borderRadius }]}>
      <Animated.View
        pointerEvents={isOpen ? 'auto' : 'none'}
        style={[
          styles.tray,
          {
            width: ACTION_WIDTH + 12,
            borderRadius,
            backgroundColor: palette.dangerSoft,
          },
          trayStyle,
        ]}
      >
        <Press
          testID={deleteTestID}
          accessibilityLabel={deleteLabel}
          onPress={handleConfirmDelete}
          haptics={false}
          style={styles.deleteBtn}
        >
          <Text
            style={{
              color: palette.danger,
              fontFamily: fonts.sansSemiBold,
              fontSize: 12,
            }}
          >
            {deleteLabel}
          </Text>
        </Press>
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.foreground, { borderRadius }, foregroundStyle]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'relative',
    overflow: 'hidden',
  },
  tray: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  deleteBtn: {
    minWidth: 78,
    minHeight: 48,
    height: '100%',
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foreground: {
    zIndex: 2,
  },
});
