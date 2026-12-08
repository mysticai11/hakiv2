import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { Press, haptic, spring } from '../motion';
import { useActiveSessionStore } from '../state/activeSessionStore';
import { useTheme } from '../theme';

export type ToastTone = 'neutral' | 'success' | 'danger';
export type ToastAnchorContext = 'tabs' | 'logger';

export interface ToastRequest {
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly tone?: ToastTone;
  readonly durationMs?: number;
  /** Optional exercise binding (`A2`): dismissed automatically if focused exercise changes. */
  readonly exerciseId?: string;
  readonly setId?: string;
}

interface ActiveToast extends ToastRequest {
  readonly id: number;
  readonly resolvedHoldMs: number;
}

interface AnchorState {
  readonly context: ToastAnchorContext;
  readonly actionBarHeight: number;
}

export interface ToastContextValue {
  readonly showToast: (req: ToastRequest) => void;
  readonly hideToast: () => void;
  readonly setToastAnchor: (context: ToastAnchorContext, actionBarHeight?: number) => void;
  readonly dismissIfExerciseChanged: (activeExerciseId: string | null) => void;
  readonly anchorContext: ToastAnchorContext;
  readonly isMounted?: boolean;
}

const DEFAULT_TOAST_HOLD_MS = 5000;
const DEFAULT_LOGGER_BAR_HEIGHT = 112;

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  hideToast: () => {},
  setToastAnchor: () => {},
  dismissIfExerciseChanged: () => {},
  anchorContext: 'tabs',
  isMounted: false,
});

let globalToastHandler: ((req: ToastRequest) => void) | null = null;

/** Imperative fallback so sheet/service callbacks can surface the single unified toast (`C13`). */
export function showGlobalToast(req: ToastRequest): void {
  globalToastHandler?.(req);
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

function InteractiveToastCard({
  toast,
  accentStripe,
  reducedMotion,
  onDismiss,
}: {
  readonly toast: ActiveToast;
  readonly accentStripe: string;
  readonly reducedMotion: boolean;
  readonly onDismiss: () => void;
}): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const enterProgress = useSharedValue(reducedMotion ? 1 : 0);
  const dragY = useSharedValue(0);
  const dragX = useSharedValue(0);
  const countdown = useSharedValue(1);

  useEffect(() => {
    dragY.value = 0;
    dragX.value = 0;
    if (reducedMotion) {
      enterProgress.value = 1;
      countdown.value = 1;
      return;
    }
    enterProgress.value = 0;
    enterProgress.value = withSpring(1, spring.settle);
    countdown.value = 1;
    countdown.value = withTiming(0, {
      duration: toast.resolvedHoldMs,
      easing: Easing.linear,
    });
  }, [toast.id, toast.resolvedHoldMs, countdown, dragX, dragY, enterProgress, reducedMotion]);

  const panDismiss = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-12, 12])
        .activeOffsetY([12, 999])
        .onUpdate((e) => {
          'worklet';
          dragX.value = e.translationX;
          if (e.translationY < 0) {
            const over = Math.abs(e.translationY);
            dragY.value = -(over / (1 + over * 0.08));
          } else {
            dragY.value = e.translationY;
          }
        })
        .onEnd((e) => {
          'worklet';
          const dismissHorizontal = Math.abs(e.translationX) > 96 || Math.abs(e.velocityX) > 520;
          const dismissDown = e.translationY > 36 || e.velocityY > 420;
          if (dismissHorizontal || dismissDown) {
            if (reducedMotion) {
              scheduleOnRN(onDismiss);
              return;
            }
            if (dismissHorizontal) {
              const dirX = e.translationX === 0 ? (e.velocityX >= 0 ? 1 : -1) : e.translationX > 0 ? 1 : -1;
              dragX.value = withSpring(
                dirX * 320,
                { ...spring.tactile, velocity: e.velocityX },
                (finished) => {
                  'worklet';
                  if (finished) scheduleOnRN(onDismiss);
                }
              );
            } else {
              dragY.value = withSpring(
                140,
                { ...spring.tactile, velocity: e.velocityY },
                (finished) => {
                  'worklet';
                  if (finished) scheduleOnRN(onDismiss);
                }
              );
            }
          } else {
            dragX.value = reducedMotion ? 0 : withSpring(0, spring.settle);
            dragY.value = reducedMotion ? 0 : withSpring(0, spring.settle);
          }
        }),
    [dragX, dragY, onDismiss, reducedMotion]
  );

  const cardMotionStyle = useAnimatedStyle(() => {
    const travel = Math.abs(dragX.value) / 140 + Math.max(0, dragY.value) / 90;
    const enterY = reducedMotion ? 0 : (1 - enterProgress.value) * 28;
    const enterScale = reducedMotion ? 1 : 0.95 + enterProgress.value * 0.05;
    const enterOpacity = reducedMotion ? 1 : Math.min(1, enterProgress.value * 1.35);
    return {
      opacity: enterOpacity * Math.max(0.25, 1 - travel * 0.55),
      transform: [
        { translateX: dragX.value },
        { translateY: enterY + dragY.value },
        { scale: enterScale },
      ],
    };
  }, [reducedMotion]);

  const countdownStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(0.001, countdown.value) }],
    opacity: reducedMotion ? 0.35 : 0.72,
  }));

  const cardContent = (
    <Animated.View
      testID="global-toast-snackbar"
      accessibilityLiveRegion="polite"
      style={[
        styles.bar,
        elevation.floating,
        {
          backgroundColor: palette.surfaceElevated,
          borderColor: palette.hairlineStrong,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.md,
          paddingStart: spacing.md,
          paddingEnd: toast.actionLabel ? spacing.xs : spacing.md,
          paddingVertical: spacing.xs,
          gap: spacing.sm,
        },
        cardMotionStyle,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: accentStripe }]} />
      <Text
        numberOfLines={2}
        style={{
          flex: 1,
          color: palette.inkPrimary,
          fontFamily: fonts.sansMedium,
          fontSize: typeScale.meta.fontSize,
        }}
      >
        {toast.message}
      </Text>
      {toast.actionLabel && toast.onAction ? (
        <Press
          testID="global-toast-action-btn"
          accessibilityRole="button"
          accessibilityLabel={toast.actionLabel}
          haptics={false}
          onPress={() => {
            haptic.light();
            const fn = toast.onAction;
            onDismiss();
            fn?.();
          }}
          style={[
            styles.actionBtn,
            {
              minHeight: targets.min,
              paddingHorizontal: spacing.md,
              borderRadius: radii.sm,
              backgroundColor: palette.well,
            },
          ]}
        >
          <Text
            style={{
              color: palette.accent,
              fontFamily: fonts.monoBold,
              fontSize: typeScale.monoMeta.fontSize,
            }}
          >
            {toast.actionLabel}
          </Text>
        </Press>
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={[styles.countdownTrack, { backgroundColor: accentStripe }, countdownStyle]}
      />
    </Animated.View>
  );

  if (Platform.OS === 'web') {
    return cardContent;
  }

  return <GestureDetector gesture={panDismiss}>{cardContent}</GestureDetector>;
}

/**
 * Single Root Toast / 5s Undo Snackbar (`A1`, `A2`, `T1`, `R3`, `C13`):
 * - Swipe-to-dismiss with spring recovery and live UI-thread countdown hairline.
 * - Inside Active Workout Logger (`anchorContext: 'logger'`): anchors strictly at
 *   `bottom = insets.bottom + actionBarHeight + 8` so `"Reps left in tank"` stays 100% visible.
 * - Inside Main Tabs (`anchorContext: 'tabs'`): clears tab rail + active resume strip cleanly.
 */
export function ToastProvider({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const parentToast = useContext(ToastContext);
  if (parentToast.isMounted) {
    return <>{children}</>;
  }
  return <ToastProviderRoot>{children}</ToastProviderRoot>;
}

function ToastProviderRoot({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { palette, spacing } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const hasActiveSession = useActiveSessionStore((s) => Boolean(s.activeSession));

  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [anchor, setAnchor] = useState<AnchorState>({
    context: 'tabs',
    actionBarHeight: DEFAULT_LOGGER_BAR_HEIGHT,
  });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextIdRef = useRef(1);

  const hideToast = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((req: ToastRequest) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const id = nextIdRef.current++;
    const holdMs = Math.max(1500, req.durationMs ?? DEFAULT_TOAST_HOLD_MS);
    setToast({ ...req, id, resolvedHoldMs: holdMs });
    AccessibilityInfo.announceForAccessibility?.(req.message);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setToast((curr) => (curr?.id === id ? null : curr));
    }, holdMs);
  }, []);

  const setToastAnchor = useCallback((context: ToastAnchorContext, actionBarHeight?: number) => {
    setAnchor((prev) => {
      const nextHeight =
        actionBarHeight !== undefined && actionBarHeight > 0
          ? Math.round(actionBarHeight)
          : prev.actionBarHeight;
      if (prev.context === context && prev.actionBarHeight === nextHeight) {
        return prev;
      }
      return { context, actionBarHeight: nextHeight };
    });
  }, []);

  const dismissIfExerciseChanged = useCallback((activeExerciseId: string | null) => {
    setToast((curr) => {
      if (!curr?.exerciseId) return curr;
      if (activeExerciseId && curr.exerciseId === activeExerciseId) return curr;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return null;
    });
  }, []);

  useEffect(() => {
    globalToastHandler = showToast;
    return () => {
      if (globalToastHandler === showToast) {
        globalToastHandler = null;
      }
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, [showToast]);

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      hideToast,
      setToastAnchor,
      dismissIfExerciseChanged,
      anchorContext: anchor.context,
      isMounted: true,
    }),
    [showToast, hideToast, setToastAnchor, dismissIfExerciseChanged, anchor.context]
  );

  const accentStripe =
    toast?.tone === 'danger'
      ? palette.danger
      : toast?.tone === 'success'
        ? palette.sage
        : palette.accent;

  const bottomOffset =
    anchor.context === 'logger'
      ? Math.max(insets.bottom, spacing.sm) + anchor.actionBarHeight + spacing.xs
      : Math.max(insets.bottom, spacing.md) + (hasActiveSession ? 132 : 84);

  return (
    <ToastContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {toast ? (
          <View
            testID="global-toast-host"
            style={[
              styles.host,
              {
                bottom: bottomOffset,
                paddingHorizontal: spacing.xl,
              },
            ]}
            pointerEvents="box-none"
          >
            <InteractiveToastCard
              key={toast.id}
              toast={toast}
              accentStripe={accentStripe}
              reducedMotion={reducedMotion}
              onDismiss={hideToast}
            />
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  host: {
    position: 'absolute',
    start: 0,
    end: 0,
    zIndex: 9999,
    elevation: 9999,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 48,
    overflow: 'hidden',
    position: 'relative',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  actionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownTrack: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    height: 2,
  },
});
