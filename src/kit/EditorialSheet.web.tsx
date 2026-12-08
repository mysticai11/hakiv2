import React, { useEffect, useMemo, type ComponentRef, type RefObject } from 'react';
import { Modal, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Press, spring } from '../motion';
import { registerOpenSheet, unregisterOpenSheet } from '../navigation/sheetRegistry';
import { useTheme } from '../theme';

export interface EditorialSheetProps {
  readonly sheetId: string;
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly detents?: readonly ('auto' | number)[];
  readonly scrollableRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  readonly scrollableOptions?: { readonly scrollingExpandsSheet?: boolean };
  readonly testID?: string;
  readonly contentStyle?: ViewStyle;
  readonly children: React.ReactNode;
}

/**
 * Web-safe `EditorialSheet` fallback rendering inside `react-native` `Modal` wrapped in its own
 * `GestureHandlerRootView` with explicit shared-value critically-damped spring entrance,
 * 3-plane surface bevels, and grabber drag-to-dismiss physics.
 */
export function EditorialSheet({
  sheetId,
  visible,
  onDismiss,
  testID,
  contentStyle,
  children,
}: EditorialSheetProps): React.JSX.Element {
  const { palette, radii, spacing, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const openProgress = useSharedValue(visible ? 1 : 0);
  const dragY = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      dragY.value = 0;
      if (reducedMotion) {
        openProgress.value = 1;
      } else {
        openProgress.value = 0;
        openProgress.value = withSpring(1, spring.sheet);
      }
      registerOpenSheet(sheetId, onDismiss);
    } else {
      openProgress.value = 0;
      unregisterOpenSheet(sheetId);
    }
    return () => {
      unregisterOpenSheet(sheetId);
    };
  }, [sheetId, visible, onDismiss, dragY, openProgress, reducedMotion]);

  const grabberPan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-6, 6])
        .onUpdate((e) => {
          'worklet';
          if (e.translationY < 0) {
            const over = Math.abs(e.translationY);
            dragY.value = -(over / (1 + over * 0.06));
          } else {
            dragY.value = e.translationY;
          }
        })
        .onEnd((e) => {
          'worklet';
          if (e.translationY > 72 || e.velocityY > 420) {
            if (reducedMotion) {
              scheduleOnRN(onDismiss);
            } else {
              dragY.value = withSpring(
                360,
                { ...spring.sheet, velocity: e.velocityY },
                (finished) => {
                  'worklet';
                  if (finished) scheduleOnRN(onDismiss);
                }
              );
            }
          } else {
            dragY.value = reducedMotion ? 0 : withSpring(0, spring.sheet);
          }
        }),
    [dragY, onDismiss, reducedMotion]
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 1 : Math.min(1, openProgress.value * 1.15),
  }));

  const sheetAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return { transform: [{ translateY: dragY.value }] };
    }
    const entranceY = (1 - openProgress.value) * 140;
    const scale = 0.96 + openProgress.value * 0.04;
    return {
      opacity: Math.min(1, openProgress.value * 1.35),
      transform: [{ translateY: entranceY + dragY.value }, { scale }],
    };
  }, [reducedMotion]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onDismiss}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View
          style={[styles.backdrop, { backgroundColor: palette.scrim }, backdropStyle]}
        >
          <Press
            depth={0}
            haptics={false}
            accessibilityRole="button"
            accessibilityLabel="Close sheet"
            style={StyleSheet.absoluteFill}
            onPress={onDismiss}
          >
            <View style={StyleSheet.absoluteFill} />
          </Press>
          <Animated.View
            testID={testID}
            style={[
              styles.sheet,
              elevation.floating,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.bevelTop,
                borderTopLeftRadius: radii.sheet,
                borderTopRightRadius: radii.sheet,
                paddingHorizontal: spacing.xl,
                paddingTop: spacing.sm,
                paddingBottom: spacing.xl,
              },
              contentStyle,
              sheetAnimStyle,
            ]}
          >
            <GestureDetector gesture={grabberPan}>
              <View style={[styles.grabberHit, { marginBottom: spacing.xs }]}>
                <View style={[styles.grabber, { backgroundColor: palette.hairlineStrong }]} />
              </View>
            </GestureDetector>
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              {children}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    zIndex: 9999,
    elevation: 9999,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    borderWidth: 1,
    maxHeight: '84%',
  },
  grabberHit: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 99,
  },
});
