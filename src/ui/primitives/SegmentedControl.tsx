import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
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
  const reducedMotion = useReducedMotion();
  const outerRadius = tokens.radius.lg;
  const pad = 3;
  const innerRadius = concentricRadius(outerRadius, pad);
  const height = compact ? 36 : 48;
  const thumbHeight = height - pad * 2;
  const verticalSlop = Math.max(0, Math.ceil((tokens.spacing.touchMin - height) / 2));

  const [trackWidth, setTrackWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const innerWidth = Math.max(0, trackWidth - pad * 2);
  const slotWidth = options.length > 0 ? innerWidth / options.length : 0;

  const thumbX = useSharedValue(0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = selectedIndex * slotWidth;
    if (reducedMotion) {
      thumbX.value = targetX;
    } else {
      thumbX.value = withSpring(targetX, tokens.motion.spring.snappy);
    }
  }, [selectedIndex, slotWidth, reducedMotion, thumbX, tokens.motion.spring.snappy]);

  const thumbAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => {
        const w = event.nativeEvent.layout.width;
        if (Math.abs(w - trackWidth) > 1) {
          setTrackWidth(w);
        }
      }}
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
      {slotWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingThumb,
            {
              top: pad,
              left: pad,
              width: slotWidth,
              height: thumbHeight,
              borderRadius: innerRadius,
              backgroundColor: tokens.color.bg.surface2,
              boxShadow: tokens.shadow.surface,
            },
            thumbAnimStyle,
          ]}
        />
      )}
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
                height: thumbHeight,
                borderRadius: innerRadius,
                backgroundColor:
                  slotWidth <= 0 && isSelected ? tokens.color.bg.surface2 : 'transparent',
                boxShadow: slotWidth <= 0 && isSelected ? tokens.shadow.surface : undefined,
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
    position: 'relative',
    flexDirection: 'row',
  },
  slidingThumb: {
    position: 'absolute',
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
