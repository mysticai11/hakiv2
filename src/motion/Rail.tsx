import React from 'react';
import {
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from './haptics';
import { spring } from './tokens';

export interface RailProps {
  readonly items: readonly string[];
  readonly index: number;
  readonly onChange: (index: number) => void;
  readonly height?: number;
  readonly pad?: number;
  readonly trackColor: string;
  readonly trackBorderColor?: string;
  readonly thumbColor: string;
  readonly thumbBorderColor?: string;
  readonly thumbTopRimColor?: string;
  readonly textColor: string;
  readonly thumbTextColor: string;
  readonly radius?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly labelStyle?: StyleProp<TextStyle>;
  readonly testID?: string;
  readonly itemTestIDs?: readonly (string | undefined)[];
  readonly itemAccessibilityLabels?: readonly (string | undefined)[];
  readonly onSwipeDetent?: (index: number) => void;
  readonly onPressOrigin?: (originX: number, originY: number, index: number) => void;
}

function RailLabel(props: {
  readonly label: string;
  readonly i: number;
  readonly selected: boolean;
  readonly pos: SharedValue<number>;
  readonly textColor: string;
  readonly thumbTextColor: string;
  readonly labelStyle?: StyleProp<TextStyle>;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly onAccessibilitySelect: (index: number) => void;
}) {
  const {
    label,
    i,
    selected,
    pos,
    textColor,
    thumbTextColor,
    labelStyle,
    testID,
    accessibilityLabel,
    onAccessibilitySelect,
  } = props;

  const animatedTextStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      pos.value,
      [i - 0.6, i, i + 0.6],
      [textColor, thumbTextColor, textColor]
    ),
  }));

  const cellTap = React.useMemo(
    () =>
      Gesture.Tap().onEnd((_e, success) => {
        'worklet';
        if (success) {
          scheduleOnRN(onAccessibilitySelect, i);
        }
      }),
    [i, onAccessibilitySelect]
  );

  return (
    <GestureDetector gesture={cellTap}>
      <View
        testID={testID}
        accessible
        accessibilityRole="tab"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected }}
        onAccessibilityTap={() => onAccessibilitySelect(i)}
        style={styles.cell}
      >
        <Animated.Text
          numberOfLines={1}
          ellipsizeMode="clip"
          style={[styles.label, labelStyle, animatedTextStyle]}
        >
          {label}
        </Animated.Text>
      </View>
    </GestureDetector>
  );
}

/**
 * Single-layer segmented control (`A7`):
 * - One `Animated.Text` per segment driven by `interpolateColor` (zero double-vision ghosting).
 * - Velocity-driven capsule smear, logarithmic edge rubber-banding, and velocity-projected snap.
 * - Vertical-scroll-safe pan thresholds (`activeOffsetX: [-6, 6]`, `failOffsetY: [-12, 12]`, `T11`).
 */
export function Rail({
  items,
  index,
  onChange,
  height = 48,
  pad = 4,
  trackColor,
  trackBorderColor,
  thumbColor,
  thumbBorderColor,
  thumbTopRimColor,
  textColor,
  thumbTextColor,
  radius,
  style,
  labelStyle,
  testID,
  itemTestIDs,
  itemAccessibilityLabels,
  onSwipeDetent,
  onPressOrigin,
}: RailProps): React.JSX.Element {
  const reducedMotion = Boolean(useReducedMotion());
  const count = Math.max(1, items.length);
  const resolvedHeight = Math.max(48, height);
  const r = radius ?? Math.round(resolvedHeight / 2.8);
  const clampedIndex = Math.min(count - 1, Math.max(0, index));

  const pos = useSharedValue(clampedIndex);
  const start = useSharedValue(clampedIndex);
  const slot = useSharedValue(80);
  const velocitySlots = useSharedValue(0);
  const lastDet = useSharedValue(clampedIndex);
  const lastEmitted = React.useRef(clampedIndex);

  const emit = React.useCallback(
    (i: number, originX?: number, originY?: number) => {
      if (originX !== undefined && originY !== undefined) {
        onPressOrigin?.(originX, originY, i);
      }
      if (lastEmitted.current !== i) {
        lastEmitted.current = i;
        onChange(i);
      }
    },
    [onChange, onPressOrigin]
  );

  const notifyDetent = React.useCallback(
    (i: number) => {
      haptic.tick();
      onSwipeDetent?.(i);
    },
    [onSwipeDetent]
  );

  const handleDirectSelect = React.useCallback(
    (i: number) => {
      const target = Math.min(count - 1, Math.max(0, i));
      if (target !== lastEmitted.current) {
        haptic.tick();
      }
      lastDet.value = target;
      pos.value = reducedMotion ? target : withSpring(target, spring.thumb);
      emit(target);
    },
    [count, emit, lastDet, pos, reducedMotion]
  );

  React.useEffect(() => {
    if (lastEmitted.current !== clampedIndex) {
      lastEmitted.current = clampedIndex;
      lastDet.value = clampedIndex;
      pos.value = reducedMotion ? clampedIndex : withSpring(clampedIndex, spring.thumb);
    }
  }, [clampedIndex, pos, lastDet, reducedMotion]);

  const pan = React.useMemo(
    () =>
      Gesture.Pan()
        .enabled(count > 1)
        .activeOffsetX([-6, 6])
        .failOffsetY([-12, 12])
        .onBegin(() => {
          'worklet';
          cancelAnimation(pos);
          start.value = pos.value;
          velocitySlots.value = 0;
        })
        .onUpdate((e) => {
          'worklet';
          const max = count - 1;
          const safeSlot = Math.max(1, slot.value);
          const raw = start.value + e.translationX / safeSlot;
          const over = raw < 0 ? raw : raw > max ? raw - max : 0;
          const band = over / (1 + Math.abs(over) * 4.2);
          pos.value = over === 0 ? raw : raw < 0 ? band : max + band;
          velocitySlots.value = e.velocityX;
          const det = Math.round(Math.min(max, Math.max(0, pos.value)));
          if (det !== lastDet.value) {
            lastDet.value = det;
            scheduleOnRN(notifyDetent, det);
          }
        })
        .onEnd((e) => {
          'worklet';
          const safeSlot = Math.max(1, slot.value);
          const v = e.velocityX / safeSlot;
          const target = Math.min(count - 1, Math.max(0, Math.round(pos.value + v * 0.085)));
          velocitySlots.value = 0;
          pos.value = reducedMotion ? target : withSpring(target, { ...spring.thumb, velocity: v });
          lastDet.value = target;
          scheduleOnRN(emit, target, e.absoluteX, e.absoluteY);
        })
        .onFinalize(() => {
          'worklet';
          velocitySlots.value = 0;
        }),
    [count, emit, lastDet, notifyDetent, pos, reducedMotion, slot, start, velocitySlots]
  );

  const tap = React.useMemo(
    () =>
      Gesture.Tap().onEnd((e, success) => {
        'worklet';
        if (!success) return;
        const safeSlot = Math.max(1, slot.value);
        const i = Math.min(count - 1, Math.max(0, Math.floor((e.x - pad) / safeSlot)));
        if (i !== Math.round(pos.value)) {
          scheduleOnRN(notifyDetent, i);
        }
        pos.value = reducedMotion ? i : withSpring(i, spring.thumb);
        lastDet.value = i;
        scheduleOnRN(emit, i, e.absoluteX, e.absoluteY);
      }),
    [count, emit, lastDet, notifyDetent, pad, pos, reducedMotion, slot]
  );

  const gesture = React.useMemo(() => Gesture.Race(pan, tap), [pan, tap]);

  const onLayout = (e: LayoutChangeEvent) => {
    const nextW = e.nativeEvent.layout.width;
    if (nextW > pad * 2) {
      slot.value = (nextW - pad * 2) / count;
    }
  };

  const thumb = useAnimatedStyle(() => {
    if (reducedMotion) {
      return {
        width: slot.value,
        transform: [{ translateX: pos.value * slot.value }],
      };
    }
    const dist = Math.abs(pos.value - Math.round(pos.value));
    const speedStretch = Math.min(0.08, Math.abs(velocitySlots.value) / 3200);
    const travelStretch = Math.min(0.14, dist * 0.28);
    const stretch = Math.min(0.16, Math.max(speedStretch, travelStretch));
    return {
      width: slot.value,
      transform: [
        { translateX: pos.value * slot.value },
        { scaleX: 1 + stretch },
        { scaleY: 1 - stretch * 0.42 },
      ],
    };
  }, [reducedMotion]);

  return (
    <GestureDetector gesture={gesture}>
      <View
        testID={testID}
        accessibilityRole="tablist"
        onLayout={onLayout}
        style={[
          styles.track,
          {
            minHeight: resolvedHeight,
            padding: pad,
            borderRadius: r + pad,
            backgroundColor: trackColor,
            borderColor: trackBorderColor ?? trackColor,
            borderWidth: trackBorderColor ? 1 : 0,
          },
          style,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              top: pad,
              bottom: pad,
              start: pad,
              borderRadius: r,
              backgroundColor: thumbColor,
              borderColor: thumbBorderColor ?? thumbColor,
              borderTopColor: thumbTopRimColor ?? thumbBorderColor ?? thumbColor,
              borderWidth: thumbBorderColor ? 1 : 0,
            },
            thumb,
          ]}
        />
        {items.map((label, i) => (
          <RailLabel
            key={`${i}-${label}`}
            label={label}
            i={i}
            selected={i === clampedIndex}
            pos={pos}
            textColor={textColor}
            thumbTextColor={thumbTextColor}
            labelStyle={labelStyle}
            testID={itemTestIDs?.[i]}
            accessibilityLabel={itemAccessibilityLabels?.[i]}
            onAccessibilitySelect={handleDirectSelect}
          />
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'stretch',
    position: 'relative',
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
