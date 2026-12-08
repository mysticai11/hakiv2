import React from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  SharedValue,
} from 'react-native-reanimated';
import { haptic } from './haptics';
import { spring } from './tokens';

type Props = {
  items: string[];
  index: number;
  onChange: (index: number) => void;
  height?: number;
  pad?: number;
  trackColor: string;
  thumbColor: string;
  textColor: string;
  thumbTextColor: string;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

function RailLabel(props: {
  label: string;
  i: number;
  pos: SharedValue<number>;
  textColor: string;
  thumbTextColor: string;
}) {
  const { label, i, pos, textColor, thumbTextColor } = props;
  const a = useAnimatedStyle(() => ({
    color: interpolateColor(pos.value, [i - 1, i, i + 1], [textColor, thumbTextColor, textColor]),
  }));
  return (
    <View style={styles.cell} pointerEvents="none">
      <Animated.Text numberOfLines={1} style={[styles.label, a]}>
        {label}
      </Animated.Text>
    </View>
  );
}

/**
 * Segmented control with a spring thumb, velocity smear, scrub, rubber band
 * and velocity-projected detent snap. Use for every segmented control and the tab pill.
 * Labels must fit on one line: shorten the copy instead of truncating.
 */
export function Rail({
  items,
  index,
  onChange,
  height = 52,
  pad = 4,
  trackColor,
  thumbColor,
  textColor,
  thumbTextColor,
  radius,
  style,
}: Props) {
  const count = items.length;
  const r = radius ?? height / 2.6;
  const pos = useSharedValue(index);
  const start = useSharedValue(0);
  const slot = useSharedValue(1);
  const lastDet = useSharedValue(index);
  const lastEmitted = React.useRef(index);

  const emit = React.useCallback(
    (i: number) => {
      lastEmitted.current = i;
      onChange(i);
    },
    [onChange],
  );

  // external changes (not caused by our own gestures)
  React.useEffect(() => {
    if (lastEmitted.current !== index) {
      lastEmitted.current = index;
      lastDet.value = index;
      pos.value = withSpring(index, spring.thumb);
    }
  }, [index, pos, lastDet]);

  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onBegin(() => {
      cancelAnimation(pos);
      start.value = pos.value;
    })
    .onUpdate((e) => {
      const max = count - 1;
      const raw = start.value + e.translationX / slot.value;
      const over = raw < 0 ? raw : raw > max ? raw - max : 0;
      const band = over / (1 + Math.abs(over) * 4.2); // rubber band at the walls
      pos.value = over === 0 ? raw : raw < 0 ? band : max + band;
      const det = Math.round(Math.min(max, Math.max(0, pos.value)));
      if (det !== lastDet.value) {
        lastDet.value = det;
        runOnJS(haptic.tick)();
      }
    })
    .onEnd((e) => {
      const v = e.velocityX / slot.value; // slots per second
      const target = Math.min(count - 1, Math.max(0, Math.round(pos.value + v * 0.085)));
      pos.value = withSpring(target, { ...spring.thumb, velocity: v });
      lastDet.value = target;
      runOnJS(emit)(target);
    });

  const tap = Gesture.Tap().onEnd((e, success) => {
    if (!success) return;
    const i = Math.min(count - 1, Math.max(0, Math.floor((e.x - pad) / slot.value)));
    if (i !== Math.round(pos.value)) runOnJS(haptic.tick)();
    pos.value = withSpring(i, spring.thumb);
    lastDet.value = i;
    runOnJS(emit)(i);
  });

  const gesture = Gesture.Race(pan, tap);

  const onLayout = (e: LayoutChangeEvent) => {
    slot.value = (e.nativeEvent.layout.width - pad * 2) / count;
  };

  const thumb = useAnimatedStyle(() => {
    const dist = Math.abs(pos.value - Math.round(pos.value));
    const stretch = Math.min(0.2, dist * 0.35); // far from a detent = moving fast = smear
    return {
      width: slot.value,
      transform: [
        { translateX: pos.value * slot.value },
        { scaleX: 1 + stretch },
        { scaleY: 1 - stretch * 0.42 },
      ],
    };
  });

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="tablist"
        onLayout={onLayout}
        style={[
          styles.track,
          { height, padding: pad, borderRadius: r + pad, backgroundColor: trackColor },
          style,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            { top: pad, bottom: pad, left: pad, borderRadius: r, backgroundColor: thumbColor },
            thumb,
          ]}
        />
        {items.map((label, i) => (
          <RailLabel
            key={label}
            label={label}
            i={i}
            pos={pos}
            textColor={textColor}
            thumbTextColor={thumbTextColor}
          />
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignItems: 'stretch' },
  thumb: { position: 'absolute' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '500' },
});
