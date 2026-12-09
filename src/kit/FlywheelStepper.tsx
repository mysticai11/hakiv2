import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Press, RollingNumber, dur, haptic, press, spring, useHoldRepeat } from '../motion';
import { useTheme } from '../theme';

const WHEEL_DETENT_DP = 22;

export interface FlywheelStepperProps {
  readonly label: string;
  readonly displayValue: string;
  readonly numericValue: number;
  readonly unitLabel?: string;
  readonly inputValue?: string;
  readonly placeholder?: string;
  readonly keyboardType?: 'decimal-pad' | 'number-pad';
  readonly onStep: (deltaSteps: number) => void;
  readonly onDirectInputChange?: (raw: string) => void;
  readonly onDirectInputCommit?: (raw: string) => void;
  readonly recoilKey?: number;
  readonly shakeKey?: number;
  readonly disabled?: boolean;
  readonly minusDisabled?: boolean;
  readonly plusDisabled?: boolean;
  readonly compact?: boolean;
  /** Load-weighted mass factor (0.55..2.25) for mechanical feel on heavy weights. */
  readonly massFactor?: number;
  readonly testID?: string;
  readonly inputTestID?: string;
  readonly minusTestID?: string;
  readonly plusTestID?: string;
  readonly accessibilityLabelPrefix?: string;
}

/**
 * Mechanical Counter Wheel & Machined >= 48dp Keycaps (`<REF>/src/web/motion/FlywheelStepper.tsx`):
 * - Center display acts as a vertically draggable mechanical counter wheel with strict
 *   tap-vs-drag discrimination (tap opens numeric keyboard ONLY when travel < 6dp, duration < 240ms,
 *   and 0 wheel detents fired; vertical drag >= 7dp locks strictly to wheel stepping).
 * - Flanking >= 48dp machined keycaps with hold-repeat acceleration (`360ms -> 72ms`),
 *   per-digit `<RollingNumber />`, sympathetic vertical recoil on `recoilKey`, and validation
 *   shake on `shakeKey`.
 */
export function FlywheelStepper({
  label,
  displayValue,
  numericValue,
  unitLabel,
  inputValue,
  placeholder = '—',
  keyboardType = 'decimal-pad',
  onStep,
  onDirectInputChange,
  onDirectInputCommit,
  recoilKey,
  shakeKey,
  disabled = false,
  minusDisabled = false,
  plusDisabled = false,
  compact = false,
  massFactor = 1.0,
  testID,
  inputTestID,
  minusTestID,
  plusTestID,
  accessibilityLabelPrefix,
}: FlywheelStepperProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, targets } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(inputValue ?? '');
  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  useEffect(() => {
    if (!editing && inputValue !== undefined) {
      setDraft(inputValue);
    }
  }, [editing, inputValue]);

  const recoilY = useSharedValue(0);
  const kickX = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const wheelOffsetY = useSharedValue(0);
  const lastRecoilRef = useRef(recoilKey);
  const lastShakeRef = useRef(shakeKey);

  useEffect(() => {
    if (recoilKey === undefined || recoilKey === lastRecoilRef.current) return;
    lastRecoilRef.current = recoilKey;
    if (reducedMotion) return;
    recoilY.value = withSequence(
      withTiming(6, { duration: dur.hitStop }),
      withSpring(0, spring.recoil)
    );
  }, [recoilKey, recoilY, reducedMotion]);

  useEffect(() => {
    if (shakeKey === undefined || shakeKey === lastShakeRef.current) return;
    lastShakeRef.current = shakeKey;
    if (reducedMotion) return;
    shakeX.value = withSequence(
      withTiming(-5, { duration: dur.shakeStep }),
      withTiming(5, { duration: dur.shakeStep }),
      withTiming(-4, { duration: dur.shakeStep }),
      withTiming(3, { duration: dur.shakeStep }),
      withTiming(0, { duration: dur.shakeStep })
    );
  }, [shakeKey, shakeX, reducedMotion]);

  const triggerStep = (delta: number) => {
    if (disabled) return;
    if (delta < 0 && minusDisabled) return;
    if (delta > 0 && plusDisabled) return;
    haptic.tick();
    if (!reducedMotion) {
      const kick = Math.sign(delta) * Math.max(2.2, 4.2 / Math.max(0.75, massFactor));
      kickX.value = withSequence(
        withTiming(kick, { duration: dur.hitStop }),
        withSpring(0, spring.pressRelease)
      );
    }
    onStepRef.current(delta);
  };

  const decHold = useHoldRepeat(() => triggerStep(-1), {
    canStep: () => !disabled && !minusDisabled,
    onBoundaryHit: () => haptic.tick(),
  });
  const incHold = useHoldRepeat(() => triggerStep(1), {
    canStep: () => !disabled && !plusDisabled,
    onBoundaryHit: () => haptic.tick(),
  });

  const openEditor = () => {
    if (disabled || !onDirectInputCommit) return;
    haptic.tick();
    setDraft(inputValue ?? (numericValue > 0 ? String(numericValue) : ''));
    setEditing(true);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
  };

  const commitEditor = () => {
    setEditing(false);
    onDirectInputCommit?.(draft);
  };

  // Vertical mechanical wheel drag state (worklet-owned)
  const wheelAccum = useSharedValue(0);
  const wheelDetents = useSharedValue(0);
  const wheelStartMs = useSharedValue(0);

  const emitWheelStep = (steps: number) => {
    haptic.tick();
    onStepRef.current(steps);
  };

  const wheelPan = Gesture.Pan()
    .enabled(!disabled && !editing)
    .minDistance(0)
    .onBegin(() => {
      'worklet';
      wheelAccum.value = 0;
      wheelDetents.value = 0;
      wheelStartMs.value = Date.now();
    })
    .onUpdate((e) => {
      'worklet';
      const dy = -e.translationY; // dragging upward increases value
      const stepCount = Math.trunc((dy - wheelAccum.value) / WHEEL_DETENT_DP);
      if (stepCount !== 0) {
        wheelAccum.value += stepCount * WHEEL_DETENT_DP;
        wheelDetents.value += Math.abs(stepCount);
        scheduleOnRN(emitWheelStep, stepCount);
      }
      if (!reducedMotion) {
        wheelOffsetY.value = Math.max(-6, Math.min(6, e.translationY * 0.14));
      }
    })
    .onFinalize((e, success) => {
      'worklet';
      wheelOffsetY.value = reducedMotion ? 0 : withSpring(0, spring.pressRelease);
      const travel = Math.hypot(e.translationX, e.translationY);
      const elapsed = Date.now() - wheelStartMs.value;
      if (success && travel < 6 && elapsed < 240 && wheelDetents.value === 0) {
        scheduleOnRN(openEditor);
      }
    });

  const cardMotionStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: recoilY.value }, { translateX: shakeX.value }],
  }));

  const valueMotionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: kickX.value }, { translateY: wheelOffsetY.value }],
  }));

  const isPlaceholder = displayValue === placeholder || displayValue === '—';
  const numLineHeight = compact ? 30 : 34;
  const numFontSize = compact ? 25 : 29;
  const prefix = accessibilityLabelPrefix ?? label;

  return (
    <Animated.View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.md,
          paddingVertical: compact ? 8 : 10,
          paddingHorizontal: 10,
        },
        cardMotionStyle,
      ]}
    >
      <View style={styles.headerRow}>
        <Text
          numberOfLines={1}
          style={{
            color: palette.inkTertiary,
            fontFamily: fonts.monoMedium,
            fontSize: typeScale.monoMicro.fontSize,
            letterSpacing: 0.5,
          }}
        >
          {label.toUpperCase()}
        </Text>
        {unitLabel ? (
          <Text
            numberOfLines={1}
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoRegular,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            {unitLabel}
          </Text>
        ) : null}
      </View>

      <View style={styles.controlsRow}>
        <Press
          testID={minusTestID}
          accessibilityLabel={`Decrease ${prefix}`}
          disabled={disabled || minusDisabled}
          haptics={false}
          depth={press.button}
          onPressIn={decHold.start}
          onPressOut={decHold.stop}
          style={[
            styles.keycap,
            {
              minWidth: targets.stepper,
              minHeight: targets.stepper,
              borderRadius: radii.sm,
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.hairlineStrong,
              borderTopColor: palette.bevelTop,
            },
          ]}
        >
          <Text style={[styles.keycapGlyph, { color: palette.inkPrimary, fontFamily: fonts.sansMedium }]}>
            −
          </Text>
        </Press>

        <View style={styles.wheelZone}>
          {editing ? (
            <TextInput
              ref={inputRef}
              testID={inputTestID}
              accessibilityLabel={`${prefix} value`}
              accessibilityHint={`Enter exact ${prefix.toLowerCase()} value`}
              value={draft}
              onChangeText={(txt) => {
                setDraft(txt);
                onDirectInputChange?.(txt);
              }}
              onEndEditing={commitEditor}
              onBlur={commitEditor}
              keyboardType={keyboardType}
              returnKeyType="done"
              selectTextOnFocus
              style={[
                styles.directInput,
                {
                  color: palette.inkPrimary,
                  backgroundColor: palette.well,
                  borderColor: palette.accentBorder,
                  borderRadius: radii.sm,
                  fontFamily: fonts.monoBold,
                  fontSize: numFontSize - 4,
                },
              ]}
            />
          ) : (
            <GestureDetector gesture={wheelPan}>
              <Animated.View
                testID={inputTestID ? `${inputTestID}-wheel` : undefined}
                style={[styles.wheelTouch, valueMotionStyle]}
              >
                {isPlaceholder ? (
                  <Text
                    style={[
                      styles.placeholderText,
                      {
                        color: palette.inkTertiary,
                        fontFamily: fonts.monoBold,
                        fontSize: numFontSize,
                        lineHeight: numLineHeight,
                      },
                    ]}
                  >
                    {placeholder}
                  </Text>
                ) : (
                  <RollingNumber
                    value={displayValue}
                    numeric={numericValue}
                    lineHeight={numLineHeight}
                    textStyle={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.monoBold,
                      fontSize: numFontSize,
                      fontVariant: ['tabular-nums'],
                    }}
                  />
                )}
              </Animated.View>
            </GestureDetector>
          )}
          {/* Hidden/direct test accessibility fallback input when not actively focused? No: use direct tap on wheel to open input, or keep input always focusable via Press! */}
        </View>

        <Press
          testID={plusTestID}
          accessibilityLabel={`Increase ${prefix}`}
          disabled={disabled || plusDisabled}
          haptics={false}
          depth={press.button}
          onPressIn={incHold.start}
          onPressOut={incHold.stop}
          style={[
            styles.keycap,
            {
              minWidth: targets.stepper,
              minHeight: targets.stepper,
              borderRadius: radii.sm,
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.hairlineStrong,
              borderTopColor: palette.bevelTop,
            },
          ]}
        >
          <Text style={[styles.keycapGlyph, { color: palette.inkPrimary, fontFamily: fonts.sansMedium }]}>
            +
          </Text>
        </Press>
      </View>

      {mode === 'dark' ? null : <View style={styles.lightFloorSpacer} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  keycap: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keycapGlyph: {
    fontSize: 20,
    lineHeight: 22,
  },
  wheelZone: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelTouch: {
    width: '100%',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  directInput: {
    width: '100%',
    minHeight: 40,
    borderWidth: 1,
    textAlign: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    fontVariant: ['tabular-nums'],
  },
  lightFloorSpacer: {
    height: 0,
  },
});
