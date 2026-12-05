import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EMPTY_METRIC, formatLoadNumber } from '../../domain/formatters';
import type { WeightUnit } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../primitives/Button';
import type { KeypadDraftState, KeypadField } from './keypadLogic';

export interface CustomKeypadProps {
  readonly draft: KeypadDraftState | null;
  readonly unit: WeightUnit;
  readonly stepValue: number; // 1.25 | 2.5 | 5
  readonly isSetAlreadyLogged: boolean;
  readonly onDigit: (key: string) => void;
  readonly onBackspace: (clearAll?: boolean) => void;
  readonly onStep: (dir: 1 | -1) => void;
  readonly onSwitchField: (field: KeypadField) => void;
  readonly onSelectRir: (rir: number) => void;
  readonly onLogSet: () => void;
  readonly onDismiss: () => void;
}

const RIR_CHOICES = [
  { value: 0, label: '0' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3+' },
] as const;

export function CustomKeypad({
  draft,
  unit,
  stepValue,
  isSetAlreadyLogged,
  onDigit,
  onBackspace,
  onStep,
  onSwitchField,
  onSelectRir,
  onLogSet,
  onDismiss,
}: CustomKeypadProps): React.JSX.Element | null {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const translateY = useSharedValue(340);

  const visible = Boolean(draft);

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        translateY.set(0);
      } else {
        translateY.set(
          withSpring(0, {
            duration: tokens.motion.spring.sheet.duration,
            dampingRatio: tokens.motion.spring.sheet.dampingRatio,
            overshootClamping: tokens.motion.spring.sheet.overshootClamping,
          })
        );
      }
    } else {
      translateY.set(
        reducedMotion
          ? 340
          : withTiming(340, { duration: tokens.motion.durationMs.fast })
      );
    }
  }, [visible, reducedMotion, translateY, tokens.motion]);

  const deckAnim = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  if (!draft) return null;

  const isWeightField = draft.field === 'weight';
  const stepLabel = isWeightField ? formatLoadNumber(stepValue, 'kg') : '1';
  const weightDisplay = draft.isBodyweight
    ? draft.weightText
      ? `+${draft.weightText} ${unit}`
      : 'BW'
    : draft.weightText
      ? `${draft.weightText} ${unit}`
      : `${EMPTY_METRIC} ${unit}`;
  const repsDisplay = draft.repsText ? `${draft.repsText} reps` : `${EMPTY_METRIC} reps`;

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          paddingBottom: Math.max(insets.bottom, tokens.spacing.xs),
        },
        deckAnim,
      ]}
    >
      {/* Top-docked non-blocking validation banner — NEVER covers keys 0-9 or ±step */}
      {draft.validationBanner && (
        <View
          accessibilityRole="alert"
          style={[
            styles.banner,
            {
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.control.destructiveBorder,
              borderRadius: tokens.radius.md,
            },
          ]}
        >
          <Text
            style={[
              styles.bannerText,
              { color: tokens.color.control.destructiveInk, fontSize: tokens.typography.size.caption },
            ]}
          >
            {draft.validationBanner}
          </Text>
        </View>
      )}

      <View
        style={[
          styles.deck,
          {
            backgroundColor: tokens.color.bg.deck,
            borderColor: tokens.color.border.strong,
            borderTopLeftRadius: tokens.radius.sheet,
            borderTopRightRadius: tokens.radius.sheet,
          },
        ]}
      >
        {/* Top bar: Weight / Reps field focus + RIR selector + Downward Chevron (⌄) Dismiss */}
        <View
          style={[
            styles.topBar,
            { borderBottomColor: tokens.color.border.hairline },
          ]}
        >
          <View style={styles.fieldRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit weight"
              onPress={() => {
                haptics.lightTick();
                onSwitchField('weight');
              }}
              style={[
                styles.fieldChip,
                {
                  backgroundColor: isWeightField
                    ? tokens.color.control.selectedBg
                    : tokens.color.bg.well,
                  borderColor: isWeightField
                    ? tokens.color.border.accent
                    : tokens.color.border.hairline,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.monoBold,
                  {
                    color: isWeightField ? tokens.color.text.primary : tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {weightDisplay}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit reps"
              onPress={() => {
                haptics.lightTick();
                onSwitchField('reps');
              }}
              style={[
                styles.fieldChip,
                {
                  backgroundColor: !isWeightField
                    ? tokens.color.control.selectedBg
                    : tokens.color.bg.well,
                  borderColor: !isWeightField
                    ? tokens.color.border.accent
                    : tokens.color.border.hairline,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.monoBold,
                  {
                    color: !isWeightField ? tokens.color.text.primary : tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {repsDisplay}
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss keypad"
            onPress={() => {
              haptics.lightTick();
              onDismiss();
            }}
            hitSlop={8}
            style={[
              styles.dismissChevron,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <Text style={[styles.chevronText, { color: tokens.color.text.primary }]}>⌄</Text>
          </Pressable>
        </View>

        {/* RIR Strip (0 | 1 | 2 | 3+) */}
        <View
          style={[
            styles.rirRow,
            { borderBottomColor: tokens.color.border.hairline },
          ]}
        >
          <Text
            style={[
              styles.rirLabel,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.mono,
              },
            ]}
          >
            RIR
          </Text>
          <View style={styles.rirGroup}>
            {RIR_CHOICES.map((choice) => {
              const selected = draft.rir === choice.value;
              return (
                <Pressable
                  key={choice.value}
                  accessibilityRole="button"
                  accessibilityLabel={`RIR ${choice.label}`}
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => {
                    haptics.lightTick();
                    onSelectRir(choice.value);
                  }}
                  style={[
                    styles.rirChip,
                    {
                      backgroundColor: selected
                        ? tokens.color.control.selectedBg
                        : tokens.color.bg.well,
                      borderColor: selected
                        ? tokens.color.control.selectedBorder
                        : tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.monoSmall,
                      {
                        color: selected ? tokens.color.control.selectedInk : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {choice.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 4x4 Lifting Numpad */}
        <View style={styles.grid}>
          {/* Row 1 */}
          <View style={styles.row}>
            {(['1', '2', '3'] as const).map((k) => (
              <Keycap key={k} label={k} onPress={() => onDigit(k)} />
            ))}
            <Keycap
              label={`−${stepLabel}`}
              secondary
              onPress={() => onStep(-1)}
            />
          </View>

          {/* Row 2 */}
          <View style={styles.row}>
            {(['4', '5', '6'] as const).map((k) => (
              <Keycap key={k} label={k} onPress={() => onDigit(k)} />
            ))}
            <Keycap
              label={`+${stepLabel}`}
              secondary
              onPress={() => onStep(1)}
            />
          </View>

          {/* Row 3 */}
          <View style={styles.row}>
            {(['7', '8', '9'] as const).map((k) => (
              <Keycap key={k} label={k} onPress={() => onDigit(k)} />
            ))}
            <Keycap
              label="⌫"
              secondary
              onPress={() => onBackspace(false)}
              onLongPress={() => onBackspace(true)}
            />
          </View>

          {/* Row 4 */}
          <View style={styles.row}>
            <Keycap
              label="."
              disabled={!isWeightField}
              onPress={() => onDigit('.')}
            />
            <Keycap label="0" onPress={() => onDigit('0')} />
            <View style={styles.logCtaSlot}>
              <Button
                label={isSetAlreadyLogged ? `✓ Save set ${draft.setIndex + 1}` : `✓ Log set ${draft.setIndex + 1}`}
                tier="logSet"
                fullWidth
                onPress={onLogSet}
              />
            </View>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

function Keycap({
  label,
  secondary = false,
  disabled = false,
  onPress,
  onLongPress,
}: {
  readonly label: string;
  readonly secondary?: boolean;
  readonly disabled?: boolean;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
}): React.JSX.Element {
  const tokens = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        if (disabled) return;
        haptics.lightTick();
        onPress();
      }}
      onLongPress={
        onLongPress
          ? () => {
              if (disabled) return;
              haptics.logSet();
              onLongPress();
            }
          : undefined
      }
      style={({ pressed }) => [
        styles.keycap,
        {
          backgroundColor: secondary ? tokens.color.bg.surface2 : tokens.color.bg.card,
          borderColor: tokens.color.border.hairline,
          borderRadius: tokens.radius.sm,
          opacity: disabled ? 0.3 : pressed ? 0.78 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.keycapText,
          {
            color: tokens.color.text.primary,
            fontSize: secondary ? tokens.typography.size.meta : tokens.typography.size.h3,
            fontFamily: tokens.typography.family.mono,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  banner: {
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  bannerText: {
    fontWeight: '600',
  },
  deck: {
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: 8,
    flex: 1,
  },
  fieldChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissChevron: {
    width: 44,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronText: {
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '600',
  },
  rirRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  rirLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  rirGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  rirChip: {
    minWidth: 42,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    padding: 10,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  keycap: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keycapText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  logCtaSlot: {
    flex: 2,
  },
  monoBold: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  monoSmall: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
