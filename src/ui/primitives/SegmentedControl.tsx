import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { concentricRadius } from '../../theme/tokens';

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly compact?: boolean;
  readonly accessibilityLabel?: string;
}

/**
 * HAKI 2026 Borderless Recessed SegmentedControl:
 * - Outer recessed trough (`bg.well` + `SHADOW_WELL`, zero perimeter border).
 * - Selected segment sits on elevated `bg.surface2` + `SHADOW_SURFACE` (zero white pill collision).
 * - Guarantees `>= 48 dp` vertical touch target via `hitSlop` on compact variants.
 * - Android-safe custom font family + weight pairing.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  accessibilityLabel,
}: SegmentedControlProps<T>): React.JSX.Element {
  const tokens = useTheme();
  const outerRadius = tokens.radius.lg;
  const pad = 3;
  const innerRadius = concentricRadius(outerRadius, pad);
  const height = compact ? 36 : 48;
  const verticalSlop = Math.max(0, Math.ceil((tokens.spacing.touchMin - height) / 2));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        {
          padding: pad,
          borderRadius: outerRadius,
          backgroundColor: tokens.color.bg.well,
          boxShadow: tokens.shadow.well,
        },
      ]}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            hitSlop={verticalSlop > 0 ? { top: verticalSlop, bottom: verticalSlop } : undefined}
            onPress={() => {
              if (!isSelected) {
                haptics.lightTick();
                onChange(opt.value);
              }
            }}
            style={[
              styles.segment,
              {
                height: height - pad * 2,
                borderRadius: innerRadius,
                backgroundColor: isSelected ? tokens.color.bg.surface2 : 'transparent',
                boxShadow: isSelected ? tokens.shadow.surface : undefined,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.25}
              style={[
                styles.label,
                {
                  fontSize: compact ? tokens.typography.size.caption : tokens.typography.size.label,
                  color: isSelected
                    ? tokens.color.text.primary
                    : tokens.color.text.muted,
                  fontFamily: isSelected
                    ? tokens.typography.family.heading
                    : tokens.typography.family.body,
                  fontWeight: isSelected
                    ? tokens.typography.weight.semibold
                    : tokens.typography.weight.medium,
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: 3,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  label: {
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
});
