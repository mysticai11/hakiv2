import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptics, triggerWorkletHaptic } from '../native/haptics';
import { useTheme } from '../theme';

export interface SlidingTrackOption {
  readonly value: string;
  readonly label: string;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

export interface SlidingTrackSelectorProps {
  readonly options: readonly SlidingTrackOption[];
  readonly selectedValue: string;
  readonly onChange: (value: string) => void;
  /** `'accent'` lifts a Frost/Ink magnetic thumb; `'raised'` lifts a neutral top-bevel surface thumb. */
  readonly variant?: 'accent' | 'raised';
  readonly minHeight?: number;
  readonly style?: ViewStyle;
  readonly testID?: string;
}

const TRACK_INSET = 4;

/**
 * Modern physics-gliding selector (`AGENTS.md` §6):
 * Recessed machined well track housing a lifted top-bevel thumb that tracks taps AND
 * horizontal finger slides with `MOTION.springs.glide`, subtle velocity elongation,
 * and live `triggerWorkletHaptic('selection')` detents.
 */
export function SlidingTrackSelector({
  options,
  selectedValue,
  onChange,
  variant = 'accent',
  minHeight,
  style,
  testID,
}: SlidingTrackSelectorProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === selectedValue)
  );
  const count = Math.max(1, options.length);

  const [trackWidth, setTrackWidth] = useState(300);
  const innerWidth = Math.max(64, trackWidth - TRACK_INSET * 2);
  const slotWidth = innerWidth / count;

  const activeIdxShared = useSharedValue(selectedIndex);
  const startIdxShared = useSharedValue(selectedIndex);
  const lastDetentShared = useSharedValue(selectedIndex);
  const stretchShared = useSharedValue(0);

  useEffect(() => {
    lastDetentShared.value = selectedIndex;
    if (reducedMotion) {
      activeIdxShared.value = selectedIndex;
      stretchShared.value = 0;
      return;
    }
    activeIdxShared.value = withSpring(selectedIndex, motion.springs.glide);
  }, [selectedIndex, reducedMotion, activeIdxShared, lastDetentShared, stretchShared, motion.springs.glide]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - trackWidth) > 1) {
      setTrackWidth(width);
    }
  };

  const commitOptionByIndex = useCallback(
    (idx: number) => {
      const target = options[idx];
      if (!target || target.value === selectedValue) return;
      onChange(target.value);
    },
    [options, selectedValue, onChange]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!reducedMotion && count > 1)
        .activeOffsetX([-8, 8])
        .failOffsetY([-18, 18])
        .onBegin(() => {
          startIdxShared.value = activeIdxShared.value;
          stretchShared.value = withTiming(1, {
            duration: motion.durationMs.press,
            easing: Easing.out(Easing.cubic),
          });
        })
        .onUpdate((e) => {
          const deltaSlots = e.translationX / Math.max(1, slotWidth);
          const nextContinuous = Math.max(0, Math.min(count - 1, startIdxShared.value + deltaSlots));
          activeIdxShared.value = nextContinuous;
          const nearest = Math.round(nextContinuous);
          if (nearest !== lastDetentShared.value) {
            lastDetentShared.value = nearest;
            triggerWorkletHaptic('selection');
            scheduleOnRN(commitOptionByIndex, nearest);
          }
        })
        .onEnd(() => {
          const finalIdx = Math.max(0, Math.min(count - 1, Math.round(activeIdxShared.value)));
          lastDetentShared.value = finalIdx;
          activeIdxShared.value = withSpring(finalIdx, motion.springs.glide);
          stretchShared.value = withTiming(0, {
            duration: motion.durationMs.fast,
            easing: Easing.out(Easing.cubic),
          });
          scheduleOnRN(commitOptionByIndex, finalIdx);
        })
        .onFinalize(() => {
          stretchShared.value = withTiming(0, {
            duration: motion.durationMs.fast,
            easing: Easing.out(Easing.cubic),
          });
        }),
    [
      reducedMotion,
      count,
      slotWidth,
      startIdxShared,
      activeIdxShared,
      stretchShared,
      lastDetentShared,
      motion.durationMs.press,
      motion.durationMs.fast,
      motion.springs.glide,
      commitOptionByIndex,
    ]
  );

  const thumbAnimStyle = useAnimatedStyle(() => ({
    width: slotWidth,
    transform: [
      { translateX: activeIdxShared.value * slotWidth },
      { scaleX: reducedMotion ? 1 : 1 + stretchShared.value * 0.04 },
      { scaleY: reducedMotion ? 1 : 1 - stretchShared.value * 0.03 },
    ],
  }));

  const isAccent = variant === 'accent';
  const thumbBg = isAccent ? palette.accent : palette.surfaceElevated;
  const thumbBorder = isAccent ? palette.accentBorder : palette.hairlineStrong;
  const thumbTopRim = isAccent && mode === 'dark' ? palette.bevelTop : palette.bevelTop;
  const activeTextColor = isAccent
    ? mode === 'dark'
      ? palette.ctaInk
      : palette.ctaInk
    : palette.inkPrimary;

  const resolvedHeight = Math.max(targets.stepper, minHeight ?? targets.stepper);

  return (
    <GestureDetector gesture={panGesture}>
      <View
        testID={testID}
        onLayout={handleLayout}
        accessibilityRole="tablist"
        style={[
          styles.well,
          {
            minHeight: resolvedHeight,
            backgroundColor: palette.well,
            borderColor: palette.wellBorder,
            borderRadius: radii.md,
          },
          style,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            elevation.surface,
            thumbAnimStyle,
            {
              backgroundColor: thumbBg,
              borderColor: thumbBorder,
              borderTopColor: thumbTopRim,
              borderRadius: Math.max(4, radii.md - TRACK_INSET),
            },
          ]}
        />
        {options.map((opt, idx) => {
          const isSelected = idx === selectedIndex;
          return (
            <Pressable
              key={opt.value}
              testID={opt.testID}
              accessibilityRole="tab"
              accessibilityLabel={opt.accessibilityLabel ?? opt.label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                if (opt.value === selectedValue) return;
                haptics.clockTick();
                onChange(opt.value);
              }}
              style={[styles.slotBtn, { minHeight: resolvedHeight - TRACK_INSET * 2 }]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.labelText,
                  {
                    color: isSelected ? activeTextColor : palette.inkSecondary,
                    fontFamily: isSelected ? fonts.sansSemiBold : fonts.sansMedium,
                    fontSize: typeScale.meta.fontSize,
                  },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  well: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    padding: TRACK_INSET,
    position: 'relative',
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    top: TRACK_INSET,
    bottom: TRACK_INSET,
    start: TRACK_INSET,
    borderWidth: 1,
  },
  slotBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  labelText: {
    fontVariant: ['tabular-nums'],
  },
});
