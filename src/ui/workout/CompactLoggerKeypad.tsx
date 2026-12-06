import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';

export interface CompactLoggerKeypadProps {
  readonly visible: boolean;
  readonly fieldLabel: string;
  readonly restBadgeText?: string | null;
  readonly allowDecimal: boolean;
  readonly stepLabel: string;
  readonly onDigit: (char: string) => void;
  readonly onBackspace: () => void;
  readonly onClear: () => void;
  readonly onStep: (direction: -1 | 1) => void;
  readonly onNext: () => void;
  readonly onDone: () => void;
}

const KEY_ROWS_DECIMAL: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', '⌫'],
];

const KEY_ROWS_INTEGER: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['C', '0', '⌫'],
];

function KeypadKey({
  label,
  accessibilityLabel,
  onPress,
  onLongPress,
  isSecondary = false,
}: {
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
  readonly isSecondary?: boolean;
}): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        if (!reducedMotion) {
          scale.value = withSpring(0.94, tokens.motion.spring.snappy);
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          scale.value = withSpring(1, tokens.motion.spring.snappy);
        }
      }}
      onPress={() => {
        haptics.keyTap();
        onPress();
      }}
      onLongPress={
        onLongPress
          ? () => {
              haptics.lightTick();
              onLongPress();
            }
          : undefined
      }
      style={[
        styles.keyCell,
        {
          backgroundColor: isSecondary ? tokens.color.bg.surface2 : tokens.color.bg.surface1,
          borderRadius: tokens.radius.sm,
        },
      ]}
    >
      <Animated.View style={animStyle}>
        <Text
          style={[
            styles.keyText,
            {
              color: isSecondary ? tokens.color.text.secondary : tokens.color.text.primary,
              fontFamily: isSecondary
                ? tokens.typography.family.heading
                : tokens.typography.family.monoBold,
              fontWeight: isSecondary
                ? tokens.typography.weight.semibold
                : tokens.typography.weight.bold,
            },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Compact Hardware Numeric Keypad (~204 dp + safe-area inset) docked inside the workout logger.
 * Keeps the active set clearly visible above the keypad without full-height keyboard occlusion.
 */
export function CompactLoggerKeypad({
  visible,
  fieldLabel,
  restBadgeText,
  allowDecimal,
  stepLabel,
  onDigit,
  onBackspace,
  onClear,
  onStep,
  onNext,
  onDone,
}: CompactLoggerKeypadProps): React.JSX.Element | null {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  if (!visible) return null;

  const rows = allowDecimal ? KEY_ROWS_DECIMAL : KEY_ROWS_INTEGER;
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInDown.springify()}
      exiting={reducedMotion ? undefined : FadeOutDown.springify()}
      style={[
        styles.container,
        {
          backgroundColor: tokens.color.bg.dock,
          borderTopColor: tokens.color.border.hairline,
          boxShadow: tokens.shadow.sheet,
          paddingBottom: bottomPad,
        },
      ]}
    >
      {/* 38 dp Action, Live Rest & Precision Bar */}
      <View
        style={[
          styles.actionBar,
          { borderBottomColor: tokens.color.border.hairline },
        ]}
      >
        <View style={styles.fieldGroup}>
          <Text
            numberOfLines={1}
            style={[
              styles.fieldLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.monoBold,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            {fieldLabel}
          </Text>
          {Boolean(restBadgeText) && (
            <View
              style={[
                styles.restChip,
                {
                  backgroundColor: tokens.color.accent.emberTint,
                  borderRadius: tokens.radius.pill,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.restChipText,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`Rest ${restBadgeText}`}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.barControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decrease by step"
            onPress={() => {
              haptics.clockTick();
              onStep(-1);
            }}
            style={[
              styles.stepPill,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text
              style={[
                styles.stepPillText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                },
              ]}
            >
              {`−${stepLabel}`}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Increase by step"
            onPress={() => {
              haptics.clockTick();
              onStep(1);
            }}
            style={[
              styles.stepPill,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text
              style={[
                styles.stepPillText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                },
              ]}
            >
              {`+${stepLabel}`}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next input"
            onPress={() => {
              haptics.lightTick();
              onNext();
            }}
            style={[
              styles.stepPill,
              {
                backgroundColor: tokens.color.bg.surface2,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text
              style={[
                styles.navText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Next
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close keypad"
            onPress={() => {
              haptics.lightTick();
              onDone();
            }}
            style={[
              styles.donePill,
              {
                backgroundColor: tokens.color.accent.emberTint,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text
              style={[
                styles.navText,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              Done
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Ultra-compact 4x3 numeric key matrix (4 x 38 dp rows) */}
      <View style={styles.grid}>
        {rows.map((row, rowIdx) => (
          <View key={`krow-${rowIdx}`} style={styles.keyRow}>
            {row.map((key) => {
              if (key === '⌫') {
                return (
                  <KeypadKey
                    key={key}
                    label={key}
                    accessibilityLabel="Backspace"
                    isSecondary
                    onPress={onBackspace}
                    onLongPress={onClear}
                  />
                );
              }
              if (key === 'C') {
                return (
                  <KeypadKey
                    key={key}
                    label="Clear"
                    accessibilityLabel="Clear value"
                    isSecondary
                    onPress={onClear}
                  />
                );
              }
              if (key === '.') {
                return (
                  <KeypadKey
                    key={key}
                    label="."
                    accessibilityLabel="Decimal point"
                    isSecondary
                    onPress={() => onDigit('.')}
                  />
                );
              }
              return (
                <KeypadKey
                  key={key}
                  label={key}
                  accessibilityLabel={`Digit ${key}`}
                  onPress={() => onDigit(key)}
                />
              );
            })}
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionBar: {
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  fieldGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  fieldLabel: {
    fontSize: 12,
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  restChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexShrink: 0,
  },
  restChipText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  barControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  stepPill: {
    minHeight: 32,
    minWidth: 40,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPillText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  donePill: {
    minHeight: 32,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: {
    fontSize: 12.5,
    includeFontPadding: false,
  },
  grid: {
    paddingHorizontal: 10,
    paddingTop: 5,
    gap: 4,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 5,
  },
  keyCell: {
    flex: 1,
    height: 35,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 18,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
