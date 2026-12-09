import React from 'react';
import {
  Platform,
  Pressable,
  type GestureResponderEvent,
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

export interface RailOrigin {
  readonly x: number;
  readonly y: number;
}

export interface RailProps {
  readonly items: readonly string[];
  readonly index: number;
  readonly onChange: (index: number, origin?: RailOrigin) => void;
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
  readonly itemCount: number;
  readonly selected: boolean;
  readonly pos: SharedValue<number>;
  readonly textColor: string;
  readonly thumbTextColor: string;
  readonly labelStyle?: StyleProp<TextStyle>;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly onDirectSelect: (index: number, originX?: number, originY?: number) => void;
}) {
  const {
    label,
    i,
    itemCount,
    selected,
    pos,
    textColor,
    thumbTextColor,
    labelStyle,
    testID,
    accessibilityLabel,
    onDirectSelect,
  } = props;

  const selectRef = React.useRef(onDirectSelect);
  selectRef.current = onDirectSelect;

  const invokeSelect = React.useCallback(
    (ox?: number, oy?: number) => {
      selectRef.current(i, ox, oy);
    },
    [i]
  );

  const animatedTextStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      pos.value,
      [i - 0.6, i, i + 0.6],
      [textColor, thumbTextColor, textColor]
    ),
  }));

  const cellTap = React.useMemo(
    () =>
      Gesture.Tap().onEnd((e, success) => {
        'worklet';
        if (success) {
          scheduleOnRN(invokeSelect, e.absoluteX, e.absoluteY);
        }
      }),
    [invokeSelect]
  );

  const compactLabelStyle = itemCount >= 4 ? styles.labelCompact : styles.label;

  if (Platform.OS === 'web') {
    const handleWebPress = (e: GestureResponderEvent) => {
      const px = e.nativeEvent?.pageX;
      const py = e.nativeEvent?.pageY;
      invokeSelect(
        typeof px === 'number' && Number.isFinite(px) ? px : undefined,
        typeof py === 'number' && Number.isFinite(py) ? py : undefined
      );
    };
    return (
      <Pressable
        testID={testID}
        accessible
        accessibilityRole="tab"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected }}
        onPress={handleWebPress}
        style={styles.cell}
      >
        <Animated.Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.82}
          ellipsizeMode="clip"
          style={[compactLabelStyle, labelStyle, animatedTextStyle]}
        >
          {label}
        </Animated.Text>
      </Pressable>
    );
  }

  return (
    <GestureDetector gesture={cellTap}>
      <View
        testID={testID}
        accessible
        accessibilityRole="tab"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected }}
        onAccessibilityTap={() => invokeSelect()}
        style={styles.cell}
      >
        <Animated.Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.82}
          ellipsizeMode="clip"
          style={[compactLabelStyle, labelStyle, animatedTextStyle]}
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
 * - Zero competing tap GestureDetectors: outer `Gesture.Pan()` handles drag-scrubbing while each
 *   segment handles direct clicks/taps cleanly on both Web and Native.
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
  const isDragging = useSharedValue(0);
  const lastEmitted = React.useRef(clampedIndex);

  const callbacksRef = React.useRef({
    onChange,
    onSwipeDetent,
    onPressOrigin,
  });
  callbacksRef.current = {
    onChange,
    onSwipeDetent,
    onPressOrigin,
  };

  const emit = React.useCallback((i: number, originX?: number, originY?: number) => {
    const cb = callbacksRef.current;
    const hasOrigin =
      typeof originX === 'number' &&
      Number.isFinite(originX) &&
      typeof originY === 'number' &&
      Number.isFinite(originY);
    if (lastEmitted.current !== i) {
      lastEmitted.current = i;
      if (hasOrigin) {
        cb.onPressOrigin?.(originX, originY, i);
      }
      React.startTransition(() => {
        cb.onChange(i, hasOrigin ? { x: originX, y: originY } : undefined);
      });
    } else if (hasOrigin && cb.onPressOrigin) {
      cb.onPressOrigin(originX, originY, i);
    }
  }, []);

  const notifyDetent = React.useCallback((i: number) => {
    haptic.tick();
    callbacksRef.current.onSwipeDetent?.(i);
  }, []);

  const handleDirectSelect = React.useCallback(
    (i: number, originX?: number, originY?: number) => {
      const target = Math.min(count - 1, Math.max(0, i));
      if (target !== lastEmitted.current) {
        haptic.tick();
      }
      lastDet.value = target;
      pos.value = reducedMotion ? target : withSpring(target, spring.thumb);
      emit(target, originX, originY);
    },
    [count, emit, lastDet, pos, reducedMotion]
  );

  React.useEffect(() => {
    if (isDragging.value) return;
    if (lastEmitted.current !== clampedIndex || Math.round(pos.value) !== clampedIndex) {
      lastEmitted.current = clampedIndex;
      lastDet.value = clampedIndex;
      pos.value = reducedMotion ? clampedIndex : withSpring(clampedIndex, spring.thumb);
    }
  }, [clampedIndex, isDragging, pos, lastDet, reducedMotion]);

  const pan = React.useMemo(
    () =>
      Gesture.Pan()
        .enabled(count > 1 && Platform.OS !== 'web')
        .activeOffsetX([-8, 8])
        .failOffsetY([-12, 12])
        .onBegin(() => {
          'worklet';
          isDragging.value = 1;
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
          isDragging.value = 0;
          velocitySlots.value = 0;
        }),
    [count, emit, isDragging, lastDet, notifyDetent, pos, reducedMotion, slot, start, velocitySlots]
  );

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
    const speedStretch = Math.min(0.1, Math.abs(velocitySlots.value) / 2800);
    const travelStretch = Math.min(0.18, dist * 0.34);
    const stretch = Math.min(0.2, Math.max(speedStretch, travelStretch));
    return {
      width: slot.value,
      transform: [
        { translateX: pos.value * slot.value },
        { scaleX: 1 + stretch },
        { scaleY: 1 - stretch * 0.38 },
      ],
    };
  }, [reducedMotion]);

  const trackContent = (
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
          itemCount={count}
          selected={i === clampedIndex}
          pos={pos}
          textColor={textColor}
          thumbTextColor={thumbTextColor}
          labelStyle={labelStyle}
          testID={itemTestIDs?.[i]}
          accessibilityLabel={itemAccessibilityLabels?.[i]}
          onDirectSelect={handleDirectSelect}
        />
      ))}
    </View>
  );

  if (Platform.OS === 'web') {
    return trackContent;
  }

  return <GestureDetector gesture={pan}>{trackContent}</GestureDetector>;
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
    paddingHorizontal: 8,
    zIndex: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  labelCompact: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
