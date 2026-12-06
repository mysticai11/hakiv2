import React, { useEffect, useId, useRef, useState } from 'react';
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
import { registerOpenSheet, unregisterOpenSheet } from '../../navigation/sheetRegistry';
import { useTheme } from '../../theme/ThemeProvider';
import { XIcon } from '../icons/HakiIcons';
import type { SheetScaffoldProps } from './SheetScaffold';

const OFFSCREEN_Y = 560;
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 850;
const HIT_SLOP_48 = { top: 8, bottom: 8, left: 8, right: 8 } as const;

/**
 * Web preview SheetScaffold matching native 2026 TrueSheet visual tokens (`bg.surface1`,
 * `24 dp` top corners, borderless Tier 2 shadow, monoline `XIcon`).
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
  const sheetId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [footerHeight, setFooterHeight] = useState(0);

  useEffect(() => {
    if (!visible) {
      unregisterOpenSheet(sheetId);
      return undefined;
    }
    registerOpenSheet(sheetId, () => {
      onCloseRef.current();
    });
    return () => unregisterOpenSheet(sheetId);
  }, [visible, sheetId]);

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
            duration: tokens.motion.spring.sheet.duration,
            dampingRatio: tokens.motion.spring.sheet.dampingRatio,
            overshootClamping: tokens.motion.spring.sheet.overshootClamping,
          })
        );
        scrimOpacity.set(
          withSpring(1, {
            duration: tokens.motion.spring.effects.duration,
            dampingRatio: tokens.motion.spring.effects.dampingRatio,
            overshootClamping: true,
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
            duration: tokens.motion.spring.sheet.duration,
            dampingRatio: tokens.motion.spring.sheet.dampingRatio,
            overshootClamping: true,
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

  const bottomScrollPad = footerHeight + insets.bottom + 16;

  if (!visible) return null;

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
              backgroundColor: tokens.color.bg.sheet,
              borderTopLeftRadius: tokens.radius.sheet,
              borderTopRightRadius: tokens.radius.sheet,
              borderTopWidth: 1,
              borderTopColor: tokens.color.border.hairline,
              paddingBottom: Math.max(insets.bottom, tokens.spacing.md),
            },
            sheetAnimStyle,
          ]}
        >
          <GestureDetector gesture={panGesture}>
            <View
              style={[
                styles.handleZone,
                { borderBottomColor: tokens.color.border.hairline },
              ]}
            >
              <View
                style={[
                  styles.handleBar,
                  { backgroundColor: tokens.color.specular.top },
                ]}
              />
              <View style={styles.headerRow}>
                <View style={styles.headerText}>
                  <Text
                    accessibilityRole="header"
                    style={[
                      styles.title,
                      {
                        color: tokens.color.text.primary,
                        fontSize: tokens.typography.size.h3,
                        fontFamily: tokens.typography.family.heading,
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
                          fontFamily: tokens.typography.family.mono,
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
                  hitSlop={HIT_SLOP_48}
                  style={[
                    styles.closeBtn,
                    {
                      backgroundColor: tokens.color.bg.surface2,
                      borderRadius: tokens.radius.md,
                    },
                  ]}
                >
                  <XIcon size={18} color={tokens.color.text.secondary} />
                </Pressable>
              </View>
            </View>
          </GestureDetector>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={[styles.bodyContent, { paddingBottom: bottomScrollPad }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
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
                  backgroundColor: tokens.color.bg.sheet,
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
    overflow: 'hidden',
  },
  handleZone: {
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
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
    includeFontPadding: false,
  },
  subtitle: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: 20,
    gap: 14,
  },
  footer: {
    borderTopWidth: 0.75,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 8,
  },
});
