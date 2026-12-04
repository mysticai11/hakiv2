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
 * 5-Tier Compliant SegmentedControl (Zero White-Pill Collision).
 * Selected segment uses elevated charcoal (`#27272A`) + `1px` `#52525B` border + `#FAFAFA` text.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  accessibilityLabel,
}: SegmentedControlProps<T>): React.JSX.Element {
  const tokens = useTheme();
  const outerRadius = tokens.radius.md;
  const pad = 3;
  const innerRadius = concentricRadius(outerRadius, pad);
  const height = compact ? tokens.spacing.touchCompact : 44;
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
          borderColor: tokens.color.border.hairline,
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
                backgroundColor: isSelected ? tokens.color.control.selectedBg : 'transparent',
                borderColor: isSelected ? tokens.color.control.selectedBorder : 'transparent',
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  fontSize: compact ? tokens.typography.size.caption : tokens.typography.size.meta,
                  color: isSelected
                    ? tokens.color.control.selectedInk
                    : tokens.color.text.secondary,
                  fontWeight: isSelected ? '600' : '500',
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
    borderWidth: 1,
    gap: 2,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 8,
  },
  label: {
    letterSpacing: 0.1,
  },
});
