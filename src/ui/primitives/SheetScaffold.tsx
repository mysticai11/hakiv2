import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '../../theme/ThemeProvider';

export interface SheetScaffoldProps {
  readonly visible: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly onClose: () => void;
  readonly footer?: React.ReactNode;
  readonly persistentBackdrop?: boolean;
  readonly children: React.ReactNode;
}

const OFFSCREEN_Y = 560;
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 850;

/**
 * Solid Opaque Bottom Sheet Scaffold:
 * - Sheet stays 100% opaque (`opacity: 1`) during `translateY` motion (zero text bleed-through).
 * - Scrim animates opacity with critically damped effects spring (`dampingRatio: 1` — zero overshoot).
 * - Footer-aware scroll padding (`footerHeight + safeAreaBottom + 16`) guarantees actions are never obscured.
 * - Velocity drag-dismiss using Gesture Handler 3 + `scheduleOnRN` (never deprecated `runOnJS`).
 */
export function SheetScaffold({
  visible,
  title,
  subtitle,
  onClose,
  footer,
  persistentBackdrop = false,
  children,
}: SheetScaffoldProps): React.JSX.Element | null {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [footerHeight, setFooterHeight] = useState(0);

  const translateY = useSharedValue(OFFSCREEN_Y);
  const scrimOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        translateY.set(0);
        scrimOpacity.set(1);
      } else {
        translateY.set(
          withSpring(0, {
            damping: tokens.motion.spring.sheet.damping,
            stiffness: tokens.motion.spring.sheet.stiffness,
            mass: tokens.motion.spring.sheet.mass,
          })
        );
        scrimOpacity.set(
          withSpring(1, {
            dampingRatio: tokens.motion.spring.effects.dampingRatio,
            duration: tokens.motion.spring.effects.duration,
          })
        );
      }
    } else {
      translateY.set(OFFSCREEN_Y);
      scrimOpacity.set(0);
    }
  }, [visible, reducedMotion, translateY, scrimOpacity, tokens.motion.spring]);

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      const clampedY = Math.max(0, event.translationY);
      translateY.set(clampedY);
    })
    .onEnd((event) => {
      if (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
        translateY.set(
          withTiming(OFFSCREEN_Y, { duration: tokens.motion.durationMs.fast })
        );
        scrimOpacity.set(withTiming(0, { duration: tokens.motion.durationMs.fast }));
        scheduleOnRN(onClose);
      } else {
        translateY.set(
          withSpring(0, {
            damping: tokens.motion.spring.sheet.damping,
            stiffness: tokens.motion.spring.sheet.stiffness,
          })
        );
      }
    });

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  const scrimAnimStyle = useAnimatedStyle(() => ({
    opacity: persistentBackdrop ? 1 : scrimOpacity.get(),
  }));

  const handleFooterLayout = (e: LayoutChangeEvent): void => {
    setFooterHeight(Math.ceil(e.nativeEvent.layout.height));
  };

  if (!visible) return null;

  const bottomScrollPad = footerHeight + insets.bottom + 16;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: tokens.color.bg.scrim },
            scrimAnimStyle,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close sheet"
            style={StyleSheet.absoluteFill}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.border.hairline,
              borderTopLeftRadius: tokens.radius.sheet,
              borderTopRightRadius: tokens.radius.sheet,
              paddingBottom: Math.max(insets.bottom, tokens.spacing.md),
            },
            sheetAnimStyle,
          ]}
        >
          <GestureDetector gesture={panGesture}>
            <View style={styles.handleZone}>
              <View
                style={[
                  styles.handleBar,
                  { backgroundColor: tokens.color.border.strong },
                ]}
              />
              <View style={styles.headerRow}>
                <View style={styles.headerText}>
                  <Text
                    style={[
                      styles.title,
                      {
                        color: tokens.color.text.primary,
                        fontSize: tokens.typography.size.h3,
                      },
                    ]}
                  >
                    {title}
                  </Text>
                  {subtitle && (
                    <Text
                      style={[
                        styles.subtitle,
                        {
                          color: tokens.color.text.secondary,
                          fontSize: tokens.typography.size.caption,
                        },
                      ]}
                    >
                      {subtitle}
                    </Text>
                  )}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss"
                  onPress={onClose}
                  hitSlop={10}
                  style={[
                    styles.closeBtn,
                    {
                      backgroundColor: tokens.color.bg.well,
                      borderColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <Text style={{ color: tokens.color.text.secondary, fontSize: 16 }}>✕</Text>
                </Pressable>
              </View>
            </View>
          </GestureDetector>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={[styles.bodyContent, { paddingBottom: bottomScrollPad }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>

          {footer && (
            <View
              onLayout={handleFooterLayout}
              style={[
                styles.footer,
                {
                  borderTopColor: tokens.color.border.hairline,
                  backgroundColor: tokens.color.bg.card,
                },
              ]}
            >
              {footer}
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  handleZone: {
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontWeight: '600',
  },
  subtitle: {
    fontWeight: '400',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
  },
});
