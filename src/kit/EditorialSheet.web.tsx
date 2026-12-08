import React, { useEffect, useMemo, type ComponentRef, type RefObject } from 'react';
import { Modal, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Press, dur, ease, spring } from '../motion';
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
 * Web-safe `EditorialSheet` fallback rendering inside `react-native` `Modal` with
 * 3-plane surface bevels, critically-damped spring entrance, and grabber drag-to-dismiss physics.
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
  const dragY = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      dragY.value = 0;
      registerOpenSheet(sheetId, onDismiss);
    } else {
      unregisterOpenSheet(sheetId);
    }
    return () => {
      unregisterOpenSheet(sheetId);
    };
  }, [sheetId, visible, onDismiss, dragY]);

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

  const sheetDragStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.value }],
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onDismiss}
    >
      <Animated.View
        entering={reducedMotion ? undefined : FadeIn.duration(dur.component).easing(ease.out)}
        style={[styles.backdrop, { backgroundColor: palette.scrim }]}
      >
        <Press
          depth={0}
          haptics={false}
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
          style={StyleSheet.absoluteFill}
          onPress={onDismiss}
        >
          <View />
        </Press>
        <Animated.View
          testID={testID}
          entering={
            reducedMotion
              ? undefined
              : FadeInDown.springify()
                  .damping(spring.sheet.damping)
                  .stiffness(spring.sheet.stiffness)
                  .mass(spring.sheet.mass)
          }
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
            sheetDragStyle,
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
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderWidth: 1,
    maxHeight: '82%',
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
