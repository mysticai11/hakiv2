import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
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
import { formatLoadNumber, formatRest, unitToKg } from '../../domain/formatters';
import {
  computeBarbellPlates,
  getPlateHeightRatio,
} from '../../domain/plates';
import { computeRestTimerSnapshot } from '../../domain/timers';
import type { WeightUnit } from '../../domain/types';
import { playRestCompleteCue } from '../../native/audio';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import {
  BackspaceIcon,
  CheckIcon,
  ChevronDownIcon,
  SkipForwardIcon,
} from '../icons/HakiIcons';
import type { KeypadDraftState, KeypadField } from './keypadLogic';

export interface CustomKeypadProps {
  readonly draft: KeypadDraftState | null;
  readonly unit: WeightUnit;
  readonly stepValue: number;
  readonly isSetAlreadyLogged: boolean;
  /** True when the focused exercise uses a plate-loaded barbell (shows Live Plate Strip in Band 1). */
  readonly isBarbell?: boolean;
  /** Optional previous set weight (kg) for changed-plate Ember flash + Copy Prev. */
  readonly prevWeightKg?: number | null;
  /** Optional previous set reps for Copy Prev on the REPS rail. */
  readonly prevReps?: number | null;
  /** Optional display badge/number for the LOG key (`SET 2`, `WARMUP`, etc.). */
  readonly setBadgeLabel?: string;
  /** Hide Band 2 RIR bar (e.g. weigh-in or duration numeric input inside bottom sheets). */
  readonly hideRirBar?: boolean;
  /** Optional override primary label for the double-height confirm key (default `LOG`). */
  readonly confirmLabel?: string;
  readonly onDigit: (key: string) => void;
  readonly onBackspace: (clearAll?: boolean) => void;
  /** Primary step (`±stepValue` on weight or `±1` on reps). */
  readonly onStep: (direction: 1 | -1, overrideStep?: number) => void;
  readonly onCopyPrev?: () => void;
  readonly onSwitchField: (field: KeypadField) => void;
  readonly onSelectRir: (rir: number | null) => void;
  readonly onLogSet: () => void;
  readonly onDismiss: () => void;
}

const RIR_OPTIONS: ReadonlyArray<{ readonly value: number | null; readonly label: string }> = [
  { value: null, label: '—' },
  { value: 0, label: '0' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3+' },
];

const HIT_SLOP_48 = { top: 8, bottom: 8, left: 8, right: 8 } as const;
const PRESS_RETENTION = { top: 10, bottom: 10, left: 10, right: 10 } as const;

interface MachinedKeyProps {
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
  readonly disabled?: boolean;
  readonly variant?: 'digit' | 'accent' | 'split';
  readonly flex?: number;
  readonly height?: number;
  readonly children: React.ReactNode;
}

/**
 * Flat matte keycap with a crisp boundary and tactile press feedback.
 */
function MachinedKey({
  accessibilityLabel,
  onPress,
  onLongPress,
  disabled = false,
  variant = 'digit',
  flex = 1,
  height = 45,
  children,
}: MachinedKeyProps): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: opacity.get(),
  }));

  const bgColor =
    variant === 'accent' ? tokens.color.accent.ember : tokens.color.bg.surface2;

  const handlePressIn = (): void => {
    if (disabled) return;
    if (reducedMotion) {
      opacity.set(0.8);
      return;
    }
    scale.set(
      withTiming(variant === 'accent' ? 0.96 : 0.97, {
        duration: tokens.motion.durationMs.pressDown,
      })
    );
    opacity.set(
      withTiming(0.88, { duration: tokens.motion.durationMs.pressDown })
    );
  };

  const handlePressOut = (): void => {
    if (reducedMotion) {
      opacity.set(1);
      return;
    }
    scale.set(
      withSpring(1, {
        stiffness: tokens.motion.spring.keyRelease.stiffness,
        damping: tokens.motion.spring.keyRelease.damping,
        mass: tokens.motion.spring.keyRelease.mass,
        overshootClamping: tokens.motion.spring.keyRelease.overshootClamping,
      })
    );
    opacity.set(withTiming(1, { duration: tokens.motion.durationMs.fast }));
  };

  return (
    <Animated.View style={[{ flex, height }, animStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        pressRetentionOffset={PRESS_RETENTION}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
        onLongPress={onLongPress}
        style={[
          styles.keyCap,
          {
            height,
            backgroundColor: bgColor,
            borderRadius: tokens.radius.md,
            borderWidth: 1,
            borderColor:
              variant === 'accent'
                ? tokens.color.accent.emberBorder
                : tokens.color.border.hairline,
            opacity: disabled ? 0.45 : 1,
          },
        ]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/**
 * HAKI 2026 Machined CustomKeypad — Exact `282 dp` Chassis Budget (`DESIGN_SYSTEM_2026.md` §6.3):
 * - Band 0 (`2 dp`): Full-bleed `accent.ember` Rest Filament with `15s` ticks + horizontal thumb scrub (`±15s` detents).
 * - Band 1 (`36 dp`): Dual Context Strip — live Rest countdown (`-15`, `+15`, `SkipForward`) OR
 *   `24 dp` Live Barbell Plate Strip when `KG` is focused on a barbell lift (changed plates flash Ember `400 ms`;
 *   single tap toggles between Plate Strip & Rest controls) + `ChevronDown` dismiss (`48 dp` hitSlop).
 * - Band 2 (`38 dp`): Direct 1-tap `RIR` segmented bar (`— | 0 | 1 | 2 | 3+`) inside recessed trough
 *   (auto-collapses cleanly on tiny `< 720 dp` screens).
 * - Band 3 (`206 dp`): 4-column machined key grid (`4 rows × 45 dp`, `4 dp` gaps, zero key borders):
 *   Cols 1–3: `1 2 3` / `4 5 6` / `7 8 9` / `. 0 ⌫`
 *   Col 4 (`116 dp`): Row 1 = `−2.5 | +2.5` (`−1 | +1` on REPS), Row 2 = `−.25 | +.25` (`Copy Prev` on REPS),
 *   Rows 3–4 (`94 dp` `accent.emberFill`): `✓ LOG` over `SET N`.
 */
export function CustomKeypad({
  draft,
  unit,
  stepValue,
  isSetAlreadyLogged,
  isBarbell = false,
  prevWeightKg = null,
  prevReps = null,
  setBadgeLabel,
  hideRirBar = false,
  confirmLabel,
  onDigit,
  onBackspace,
  onStep,
  onCopyPrev,
  onSelectRir,
  onLogSet,
  onDismiss,
}: CustomKeypadProps): React.JSX.Element | null {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const isUltraShortScreen = windowHeight < 620;

  const restTimer = useActiveSessionStore((s) => s.restTimer);
  const adjustRest = useActiveSessionStore((s) => s.adjustRest);
  const dismissRest = useActiveSessionStore((s) => s.dismissRest);
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);

  const [restSnapshot, setRestSnapshot] = useState(() =>
    computeRestTimerSnapshot(restTimer, Date.now())
  );
  const [preferRestStrip, setPreferRestStrip] = useState(false);
  const [rirExpandedOnTiny, setRirExpandedOnTiny] = useState(false);
  const [plateFlashActive, setPlateFlashActive] = useState(false);
  const firedExpiryRef = useRef<number | null>(null);
  const scrubAccumRef = useRef(0);

  // Sync live rest timer snapshot inside Band 0 & Band 1
  useEffect(() => {
    const sync = (): void => {
      const next = computeRestTimerSnapshot(restTimer, Date.now());
      setRestSnapshot(next);
      if (
        next.status === 'expired' &&
        next.endsAtMs !== null &&
        firedExpiryRef.current !== next.endsAtMs
      ) {
        firedExpiryRef.current = next.endsAtMs;
        haptics.restComplete();
        void playRestCompleteCue();
      }
    };

    sync();
    if (restTimer.acknowledged || restTimer.endsAtMs === null) return undefined;

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    const id = setInterval(sync, 500);
    return () => {
      clearInterval(id);
      appSub.remove();
    };
  }, [restTimer]);

  // Reset user strip preference when switching set/exercise
  useEffect(() => {
    setPreferRestStrip(false);
  }, [draft?.exerciseIndex, draft?.setIndex]);

  const parsedWeightKg = useMemo(() => {
    if (!draft) return 0;
    const n = parseFloat(draft.weightText);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return unitToKg(n, unit);
  }, [draft, unit]);

  const plateSolution = useMemo(() => {
    if (!isBarbell || !draft || draft.isBodyweight) return null;
    return computeBarbellPlates(parsedWeightKg, {
      unit,
      barWeightKg,
      plateInventoryKg: availablePlatesKg,
      prevWeightKg,
    });
  }, [isBarbell, draft, parsedWeightKg, unit, barWeightKg, availablePlatesKg, prevWeightKg]);

  // Flash changed plates in Ember for 400ms whenever barbell weight changes
  useEffect(() => {
    if (!plateSolution || !plateSolution.hasChangesFromPrev) {
      setPlateFlashActive(false);
      return undefined;
    }
    setPlateFlashActive(true);
    const timer = setTimeout(() => {
      setPlateFlashActive(false);
    }, tokens.motion.durationMs.plateFlash);
    return () => clearTimeout(timer);
  }, [plateSolution, tokens.motion.durationMs.plateFlash]);

  const handleScrubDetent = (deltaSec: number): void => {
    haptics.clockTick();
    void adjustRest(deltaSec);
  };

  // Horizontal thumb scrub across Band 0/1 Rest Filament adjusts rest in ±15s detents
  const filamentScrub = Gesture.Pan()
    .enabled(restSnapshot.status === 'running')
    .activeOffsetX([-12, 12])
    .onStart(() => {
      scrubAccumRef.current = 0;
    })
    .onUpdate((e) => {
      const stepPx = 28;
      const steps = Math.trunc((e.translationX - scrubAccumRef.current) / stepPx);
      if (steps !== 0) {
        scrubAccumRef.current += steps * stepPx;
        scheduleOnRN(handleScrubDetent, steps * 15);
      }
    });

  if (!draft) return null;

  const isWeight = draft.field === 'weight';
  const showPlateMode =
    isBarbell &&
    !draft.isBodyweight &&
    isWeight &&
    !preferRestStrip &&
    Boolean(plateSolution);

  const restActive = restSnapshot.status !== 'idle';
  const restExpired = restSnapshot.status === 'expired';
  const primaryStepLabel = isWeight
    ? formatLoadNumber(stepValue, unit)
    : '1';
  const microStep = 0.25;
  const canCopyPrev = Boolean(
    onCopyPrev &&
      ((prevWeightKg !== null && prevWeightKg > 0) || (prevReps !== null && prevReps > 0))
  );
  const logSubtitle = confirmLabel
    ? (setBadgeLabel ?? 'DONE')
    : setBadgeLabel
      ? `SET ${setBadgeLabel}`
      : `SET ${draft.setIndex + 1}`;
  const bottomSafePad = hideRirBar ? 6 : Math.max(insets.bottom, 6);

  return (
    <View
      style={[
        styles.chassis,
        {
          backgroundColor: tokens.color.bg.well,
          paddingBottom: bottomSafePad,
        },
      ]}
    >
      {/* BAND 0 (2 dp): Full-Bleed Scrubbable Rest Filament with 15s tick notches */}
      <GestureDetector gesture={filamentScrub}>
        <View
          style={[
            styles.filamentTrack,
            { backgroundColor: tokens.color.border.hairline },
          ]}
        >
          {restActive && (
            <View
              style={[
                styles.filamentFill,
                {
                  width: `${restExpired ? 100 : restSnapshot.progressPct}%`,
                  backgroundColor: tokens.color.accent.ember,
                },
              ]}
            />
          )}
          {/* Subtle 15s vernier registration ticks along the filament */}
          <View style={styles.filamentTicksRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <View
                key={n}
                style={[
                  styles.filamentTick,
                  { backgroundColor: tokens.color.bg.well },
                ]}
              />
            ))}
          </View>
        </View>
      </GestureDetector>

      {/* BAND 1 (36 dp): Dual Context Strip (Live Rest Controls <-> Live Barbell Plate Strip) */}
      <View style={styles.band1Strip}>
        {showPlateMode && plateSolution ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle between plate strip and rest timer"
            onPress={() => {
              haptics.lightTick();
              setPreferRestStrip(true);
            }}
            style={styles.plateStripPressable}
          >
            {/* End-on loaded sleeve diagram */}
            <View style={styles.sleeveVisual}>
              <View
                style={[
                  styles.barCollar,
                  { backgroundColor: tokens.color.border.control },
                ]}
              />
              {plateSolution.displaySleeveDisks.length === 0 ? (
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                  style={[
                    styles.contextMono,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {plateSolution.isBarOnly ? 'BAR ONLY' : 'ENTER LOAD'}
                </Text>
              ) : (
                <View style={styles.disksRow}>
                  {plateSolution.displaySleeveDisks.slice(0, 8).map((disk, dIdx) => {
                    const h = Math.round(22 * getPlateHeightRatio(disk.weight, unit));
                    const w = disk.weight >= (unit === 'lb' ? 35 : 15) ? 5 : disk.weight >= (unit === 'lb' ? 10 : 5) ? 4 : 3;
                    const highlight = plateFlashActive && disk.isChanged;
                    return (
                      <View
                        key={`${disk.weight}-${dIdx}`}
                        style={[
                          styles.plateDisk,
                          {
                            height: h,
                            width: w,
                            backgroundColor: highlight
                              ? tokens.color.accent.ember
                              : tokens.color.text.primary,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
              )}
            </View>

            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={[
                styles.plateFormulaText,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {plateSolution.displayPerSide.length > 0
                ? `${plateSolution.displayPerSide
                    .map((p) =>
                      p.count > 1
                        ? `${p.count}×${formatLoadNumber(p.weight, unit)}`
                        : formatLoadNumber(p.weight, unit)
                    )
                    .join(' + ')} /side${plateSolution.isExact ? '' : ' ≈'}`
                : `${formatLoadNumber(plateSolution.displayBarWeight, unit)} ${unit} bar`}
            </Text>

            {restActive && (
              <View style={styles.miniRestPill}>
                <View
                  style={[
                    styles.restPip,
                    { backgroundColor: tokens.color.accent.ember },
                  ]}
                />
                <Text
                  maxFontSizeMultiplier={1.2}
                  style={[
                    styles.contextMono,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {restExpired ? 'READY' : formatRest(restSnapshot.remainingSeconds)}
                </Text>
              </View>
            )}
          </Pressable>
        ) : (
          <View style={styles.restStripRow}>
            {restActive ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBarbell && isWeight ? 'Show barbell plate strip' : 'Rest timer status'
                  }
                  onPress={() => {
                    if (isBarbell && isWeight) {
                      haptics.lightTick();
                      setPreferRestStrip(false);
                    }
                  }}
                  style={styles.restStatusLeft}
                >
                  <View
                    style={[
                      styles.restPip,
                      { backgroundColor: tokens.color.accent.ember },
                    ]}
                  />
                  <Text
                    maxFontSizeMultiplier={1.25}
                    style={[
                      styles.restReadout,
                      {
                        color: restExpired
                          ? tokens.color.accent.ember
                          : tokens.color.text.primary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {restExpired ? 'READY' : formatRest(restSnapshot.remainingSeconds)}
                  </Text>
                </Pressable>

                <View style={styles.restControls}>
                  {!restExpired && (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Subtract 15 seconds"
                        hitSlop={HIT_SLOP_48}
                        onPress={() => {
                          haptics.clockTick();
                          void adjustRest(-15);
                        }}
                        style={styles.stripActionBtn}
                      >
                        <Text
                          maxFontSizeMultiplier={1.2}
                          style={[
                            styles.stripActionText,
                            {
                              color: tokens.color.text.secondary,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          −15
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Add 15 seconds"
                        hitSlop={HIT_SLOP_48}
                        onPress={() => {
                          haptics.clockTick();
                          void adjustRest(15);
                        }}
                        style={styles.stripActionBtn}
                      >
                        <Text
                          maxFontSizeMultiplier={1.2}
                          style={[
                            styles.stripActionText,
                            {
                              color: tokens.color.text.secondary,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          +15
                        </Text>
                      </Pressable>
                    </>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={restExpired ? 'Dismiss rest timer' : 'Skip rest timer'}
                    hitSlop={HIT_SLOP_48}
                    onPress={() => {
                      haptics.lightTick();
                      void dismissRest();
                    }}
                    style={styles.stripIconBtn}
                  >
                    <SkipForwardIcon size={16} color={tokens.color.text.secondary} />
                  </Pressable>
                </View>
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isBarbell && isWeight ? 'Show barbell plate strip' : 'Active field indicator'
                }
                onPress={() => {
                  if (isBarbell && isWeight) {
                    haptics.lightTick();
                    setPreferRestStrip(false);
                  }
                }}
                style={styles.restStatusLeft}
              >
                <Text
                  maxFontSizeMultiplier={1.2}
                  style={[
                    styles.contextHint,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {isWeight ? `${unit.toUpperCase()} INPUT` : 'REPS INPUT'}
                  {isBarbell && isWeight ? ' · PLATES' : ''}
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Ultra-short (< 620 dp) fallback RIR toggle pill so RIR is never unreachable */}
        {!hideRirBar && isUltraShortScreen && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle RIR selector"
            accessibilityState={{ expanded: rirExpandedOnTiny }}
            hitSlop={HIT_SLOP_48}
            onPress={() => {
              haptics.clockTick();
              setRirExpandedOnTiny((v) => !v);
            }}
            style={[
              styles.stripActionBtn,
              {
                backgroundColor:
                  draft.rir !== null
                    ? tokens.color.accent.emberTint
                    : tokens.color.bg.surface2,
                borderRadius: tokens.radius.xs,
                paddingHorizontal: 8,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.stripActionText,
                {
                  color:
                    draft.rir !== null
                      ? tokens.color.accent.ember
                      : tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              {draft.rir !== null ? `RIR ${draft.rir >= 3 ? '3+' : draft.rir}` : 'RIR'}
            </Text>
          </Pressable>
        )}

        {/* Dismiss the slide-up keypad */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done; hide keypad"
          hitSlop={HIT_SLOP_48}
          onPress={() => {
            haptics.lightTick();
            onDismiss();
          }}
          style={styles.dismissChevronBtn}
        >
          <Text
            style={[
              styles.doneLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
              },
            ]}
          >
            Done
          </Text>
          <ChevronDownIcon size={16} color={tokens.color.text.secondary} />
        </Pressable>
      </View>

      {/* BAND 2 (38 dp): Direct 1-tap RIR Bar (always visible on >= 620 dp; expandable on < 620 dp) */}
      {!hideRirBar && (!isUltraShortScreen || rirExpandedOnTiny) && (
        <View style={styles.band2Rir}>
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.rirLabel,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.heading,
              },
            ]}
          >
            RIR
          </Text>
          <View
            style={[
              styles.rirTrough,
              {
                backgroundColor: tokens.color.bg.canvas,
                borderRadius: tokens.radius.sm,
                borderWidth: 1,
                borderColor: tokens.color.border.hairline,
              },
            ]}
          >
            {RIR_OPTIONS.map((opt) => {
              const selected = draft.rir === opt.value;
              return (
                <Pressable
                  key={opt.label}
                  accessibilityRole="button"
                  accessibilityLabel={
                    opt.value === null ? 'Clear RIR' : `Set RIR ${opt.label}`
                  }
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 9, bottom: 9, left: 2, right: 2 }}
                  onPress={() => {
                    haptics.clockTick();
                    onSelectRir(opt.value);
                  }}
                  style={[
                    styles.rirSegment,
                    selected && {
                      backgroundColor: tokens.color.bg.surface2,
                      borderRadius: tokens.radius.xs,
                      borderWidth: 1,
                      borderColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={[
                      styles.rirSegmentText,
                      {
                        color: selected
                          ? tokens.color.accent.ember
                          : tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* BAND 3 (206 dp): 4-Column Machined Key Grid (`4 rows × 45 dp`, `4 dp` gaps) */}
      <View style={styles.band3Grid}>
        {/* Left 3 Columns: Numeric Matrix (1-9, ., 0, ⌫) */}
        <View style={styles.digitsMatrix}>
          {[
            ['1', '2', '3'],
            ['4', '5', '6'],
            ['7', '8', '9'],
          ].map((row, rIdx) => (
            <View key={rIdx} style={styles.keyRow}>
              {row.map((digit) => (
                <MachinedKey
                  key={digit}
                  accessibilityLabel={`Digit ${digit}`}
                  onPress={() => {
                    haptics.keyTap();
                    onDigit(digit);
                  }}
                >
                  <Text
                    maxFontSizeMultiplier={1.25}
                    style={[
                      styles.digitText,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                        fontSize: tokens.typography.size.keypad,
                      },
                    ]}
                  >
                    {digit}
                  </Text>
                </MachinedKey>
              ))}
            </View>
          ))}

          {/* Bottom Row: . | 0 | Backspace */}
          <View style={styles.keyRow}>
            <MachinedKey
              accessibilityLabel="Decimal point"
              disabled={!isWeight}
              onPress={() => {
                haptics.keyTap();
                onDigit('.');
              }}
            >
              <Text
                maxFontSizeMultiplier={1.25}
                style={[
                  styles.digitText,
                  {
                    color: isWeight
                      ? tokens.color.text.primary
                      : tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                    fontSize: tokens.typography.size.keypad,
                  },
                ]}
              >
                .
              </Text>
            </MachinedKey>

            <MachinedKey
              accessibilityLabel="Digit 0"
              onPress={() => {
                haptics.keyTap();
                onDigit('0');
              }}
            >
              <Text
                maxFontSizeMultiplier={1.25}
                style={[
                  styles.digitText,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                    fontSize: tokens.typography.size.keypad,
                  },
                ]}
              >
                0
              </Text>
            </MachinedKey>

            <MachinedKey
              accessibilityLabel="Backspace"
              onPress={() => {
                haptics.keyTap();
                onBackspace(false);
              }}
              onLongPress={() => {
                haptics.clockTick();
                onBackspace(true);
              }}
            >
              <BackspaceIcon size={20} color={tokens.color.text.secondary} />
            </MachinedKey>
          </View>
        </View>

        {/* Right Column (`116 dp` Thumb Rail): Steppers + Double-Height Ember LOG Anchor */}
        <View style={styles.thumbRail}>
          {/* Row 1 (`45 dp`): Split −2.5 | +2.5 (or −1 | +1 on REPS) */}
          <View style={styles.splitRow}>
            <MachinedKey
              accessibilityLabel={`Subtract ${primaryStepLabel}`}
              variant="split"
              onPress={() => {
                haptics.clockTick();
                onStep(-1);
              }}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={[
                  styles.splitText,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {`−${primaryStepLabel}`}
              </Text>
            </MachinedKey>

            <MachinedKey
              accessibilityLabel={`Add ${primaryStepLabel}`}
              variant="split"
              onPress={() => {
                haptics.clockTick();
                onStep(1);
              }}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={[
                  styles.splitText,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {`+${primaryStepLabel}`}
              </Text>
            </MachinedKey>
          </View>

          {/* Row 2 (`45 dp`): Split −.25 | +.25 on KG, or full-width Copy Prev on REPS */}
          {isWeight ? (
            <View style={styles.splitRow}>
              <MachinedKey
                accessibilityLabel="Subtract 0.25"
                variant="split"
                onPress={() => {
                  haptics.clockTick();
                  onStep(-1, microStep);
                }}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={[
                    styles.microStepText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  −.25
                </Text>
              </MachinedKey>

              <MachinedKey
                accessibilityLabel="Add 0.25"
                variant="split"
                onPress={() => {
                  haptics.clockTick();
                  onStep(1, microStep);
                }}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={[
                    styles.microStepText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  +.25
                </Text>
              </MachinedKey>
            </View>
          ) : (
            <View style={styles.splitRow}>
              <MachinedKey
                accessibilityLabel="Copy previous set values"
                disabled={!canCopyPrev}
                onPress={() => {
                  haptics.clockTick();
                  onCopyPrev?.();
                }}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={[
                    styles.copyPrevText,
                    {
                      color: canCopyPrev
                        ? tokens.color.text.primary
                        : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.heading,
                    },
                  ]}
                >
                  Copy Prev
                </Text>
              </MachinedKey>
            </View>
          )}

          {/* Rows 3–4 (`96 dp` Double-Height Copper-Ember Anchor): ✓ LOG over SET N */}
          <View style={styles.logAnchorWrap}>
            <MachinedKey
              accessibilityLabel={
                isSetAlreadyLogged ? `Update ${logSubtitle}` : `Log ${logSubtitle}`
              }
              variant="accent"
              height={96}
              onPress={() => {
                onLogSet();
              }}
            >
              <View style={styles.logKeyInner}>
                <View style={styles.logKeyTopRow}>
                  <CheckIcon size={16} color={tokens.color.accent.onEmber} strokeWidth={2.4} />
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                    style={[
                      styles.logPrimaryText,
                      {
                        color: tokens.color.accent.onEmber,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {confirmLabel ?? (isSetAlreadyLogged ? 'SAVE' : 'LOG')}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={[
                    styles.logSubText,
                    {
                      color: tokens.color.accent.onEmber,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  {logSubtitle}
                </Text>
              </View>
            </MachinedKey>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chassis: {
    width: '100%',
  },
  filamentTrack: {
    height: 3,
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  filamentFill: {
    height: '100%',
  },
  filamentTicksRow: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    pointerEvents: 'none',
  },
  filamentTick: {
    width: 1,
    height: '100%',
    opacity: 0.65,
  },
  band1Strip: {
    height: 38,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  plateStripPressable: {
    flex: 1,
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sleeveVisual: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 24,
  },
  barCollar: {
    width: 3,
    height: 10,
    borderRadius: 1,
  },
  disksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  plateDisk: {
    borderRadius: 1,
  },
  plateFormulaText: {
    flex: 1,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  miniRestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  restStripRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  restStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
  },
  restPip: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  restReadout: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  contextMono: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  contextHint: {
    fontSize: 11,
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  restControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stripActionBtn: {
    minWidth: 36,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  stripActionText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  stripIconBtn: {
    width: 32,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissChevronBtn: {
    minWidth: 48,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  doneLabel: {
    fontSize: 11,
    includeFontPadding: false,
  },
  band2Rir: {
    height: 38,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rirLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
    width: 26,
    includeFontPadding: false,
  },
  rirTrough: {
    flex: 1,
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 2,
    gap: 2,
  },
  rirSegment: {
    flex: 1,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rirSegmentText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  band3Grid: {
    height: 210,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    gap: 6,
  },
  digitsMatrix: {
    flex: 1,
    gap: 6,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 6,
    height: 45,
  },
  thumbRail: {
    width: 118,
    gap: 6,
  },
  splitRow: {
    flexDirection: 'row',
    gap: 6,
    height: 45,
  },
  logAnchorWrap: {
    height: 96,
  },
  keyCap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitText: {
    fontSize: 21,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  splitText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  microStepText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  copyPrevText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  logKeyInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  logKeyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  logPrimaryText: {
    fontSize: 15,
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  logSubText: {
    fontSize: 10,
    letterSpacing: 0.8,
    opacity: 0.85,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
