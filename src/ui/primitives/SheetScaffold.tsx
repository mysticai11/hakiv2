import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { TrueSheet } from '@lodev09/react-native-true-sheet';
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

export interface SheetScaffoldProps {
  readonly visible: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly onClose: () => void;
  readonly footer?: React.ReactNode;
  readonly persistentBackdrop?: boolean;
  readonly detents?: Array<'auto' | number>;
  readonly children: React.ReactNode;
}

const OFFSCREEN_Y = 560;
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 850;

/**
 * Native-Backed Opaque Bottom Sheet Scaffold:
 * - On Android/iOS: backed by `@lodev09/react-native-true-sheet` (native opaque surface,
 *   built-in keyboard & TalkBack focus handling, zero backdrop flash across step transitions
 *   when kept mounted for `Finish -> Complete -> Share`, and `onDidDismiss` synced to the
 *   5-level Android Back Arbiter).
 * - On Web preview: falls back seamlessly to an opaque Reanimated + Gesture Handler 3 sheet.
 * - Footer-aware scroll padding (`footerHeight + safeAreaBottom + 16`) guarantees actions are
 *   never obscured.
 */
export function SheetScaffold({
  visible,
  title,
  subtitle,
  onClose,
  footer,
  persistentBackdrop = false,
  detents = ['auto', 0.92],
  children,
}: SheetScaffoldProps): React.JSX.Element | null {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const sheetId = useId();
  const trueSheetRef = useRef<TrueSheet>(null);
  const wasPresentedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [footerHeight, setFooterHeight] = useState(0);

  // Sync open sheet with Android 5-level Back Arbiter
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

  // Native TrueSheet present/dismiss lifecycle on Android/iOS
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (visible && !wasPresentedRef.current) {
      wasPresentedRef.current = true;
      void trueSheetRef.current?.present(0, !reducedMotion).catch(() => undefined);
    } else if (!visible && wasPresentedRef.current) {
      wasPresentedRef.current = false;
      void trueSheetRef.current?.dismiss(!reducedMotion).catch(() => undefined);
    }
  }, [visible, reducedMotion]);

  // Web Reanimated fallback shared values
  const translateY = useSharedValue(OFFSCREEN_Y);
  const scrimOpacity = useSharedValue(0);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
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

  const headerNode = (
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
  );

  // Native Android & iOS path: TrueSheet (kept mounted while visible so multi-step chains never flash)
  if (Platform.OS !== 'web') {
    return (
      <TrueSheet
        ref={trueSheetRef}
        detents={detents}
        cornerRadius={tokens.radius.sheet}
        backgroundColor={tokens.color.bg.card}
        dimmed
        grabber
        grabberOptions={{
          color: tokens.color.border.strong,
          width: 36,
          height: 4,
        }}
        onDidDismiss={() => {
          wasPresentedRef.current = false;
          unregisterOpenSheet(sheetId);
          if (visible) {
            onCloseRef.current();
          }
        }}
      >
        {visible ? (
          <View
            style={[
              styles.nativeContainer,
              { paddingBottom: Math.max(insets.bottom, tokens.spacing.md) },
            ]}
          >
            <View style={styles.nativeHeader}>{headerNode}</View>
            <ScrollView
              nestedScrollEnabled
              style={styles.bodyScroll}
              contentContainerStyle={[
                styles.bodyContent,
                { paddingBottom: bottomScrollPad },
              ]}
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
          </View>
        ) : null}
      </TrueSheet>
    );
  }

  // Web preview fallback path: Opaque Reanimated sheet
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
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.border.hairline,
              borderTopLeftRadius: tokens.radius.sheet,
              borderTopRightRadius: tokens.radius.sheet,
              borderCurve: 'continuous',
              boxShadow: tokens.shadow.sheet,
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
              {headerNode}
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
  nativeContainer: {
    maxHeight: '100%',
  },
  nativeHeader: {
    paddingTop: 22,
    paddingHorizontal: 16,
    paddingBottom: 12,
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
