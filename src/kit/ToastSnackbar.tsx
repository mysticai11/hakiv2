import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../native/haptics';
import { useActiveSessionStore } from '../state/activeSessionStore';
import { useTheme } from '../theme';

export type ToastTone = 'neutral' | 'success' | 'danger';

export interface ToastRequest {
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly tone?: ToastTone;
  readonly durationMs?: number;
}

interface ActiveToast extends ToastRequest {
  readonly id: number;
}

export interface ToastContextValue {
  readonly showToast: (req: ToastRequest) => void;
  readonly hideToast: () => void;
  readonly isMounted?: boolean;
}

const DEFAULT_TOAST_HOLD_MS = 5000;

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  hideToast: () => {},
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

/**
 * Single Root Toast / 5s Undo Snackbar (`T1`, `R3`, `C13`):
 * Clears tab rail, active resume strip, and gesture insets automatically.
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
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const hasActiveSession = useActiveSessionStore((s) => Boolean(s.activeSession));

  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextIdRef = useRef(1);

  const hideToast = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (req: ToastRequest) => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const id = nextIdRef.current++;
      setToast({ ...req, id });
      AccessibilityInfo.announceForAccessibility?.(req.message);
      const holdMs = Math.max(1500, req.durationMs ?? DEFAULT_TOAST_HOLD_MS);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setToast((curr) => (curr?.id === id ? null : curr));
      }, holdMs);
    },
    []
  );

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

  const value = useMemo(() => ({ showToast, hideToast, isMounted: true }), [showToast, hideToast]);

  const accentStripe =
    toast?.tone === 'danger'
      ? palette.danger
      : toast?.tone === 'success'
        ? palette.sage
        : palette.accent;

  const bottomOffset =
    Math.max(insets.bottom, spacing.md) + (hasActiveSession ? 132 : 84);

  return (
    <ToastContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {toast ? (
          <Animated.View
            key={toast.id}
            entering={
              reducedMotion
                ? undefined
                : FadeInDown.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
            }
            exiting={
              reducedMotion
                ? undefined
                : FadeOutDown.duration(motion.durationMs.fast).easing(Easing.out(Easing.cubic))
            }
            style={[
              styles.host,
              {
                bottom: bottomOffset,
                paddingHorizontal: spacing.xl,
              },
            ]}
            pointerEvents="box-none"
          >
            <View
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
                <Pressable
                  testID="global-toast-action-btn"
                  accessibilityRole="button"
                  accessibilityLabel={toast.actionLabel}
                  onPress={() => {
                    haptics.keyTap();
                    const fn = toast.onAction;
                    hideToast();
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
                </Pressable>
              ) : null}
            </View>
          </Animated.View>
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
    zIndex: 90,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 48,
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
});
