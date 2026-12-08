import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { dur, ease } from './tokens';

type GlyphProps = { ch: string; dir: 1 | -1; lineHeight: number; textStyle: StyleProp<TextStyle> };

/** One character. When it changes, the old one rolls out and the new one rolls in. */
function Glyph({ ch, dir, lineHeight, textStyle }: GlyphProps) {
  const [cur, setCur] = React.useState(ch);
  const [prev, setPrev] = React.useState<string | null>(null);
  const p = useSharedValue(1); // 0 = just changed, 1 = settled
  const d = useSharedValue<number>(dir);

  React.useEffect(() => {
    if (ch === cur) return;
    d.value = dir;
    setPrev(cur);
    setCur(ch);
    p.value = 0;
    p.value = withTiming(1, { duration: dur.fast, easing: ease.out }, (finished) => {
      if (finished) runOnJS(setPrev)(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch]);

  const incoming = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * lineHeight * d.value }],
  }));
  const outgoing = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [{ translateY: -p.value * lineHeight * d.value }],
  }));

  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      {/* invisible copy sizes the cell */}
      <Text style={[textStyle, styles.sizer, { lineHeight }]}>{cur}</Text>
      {prev !== null && (
        <Animated.Text style={[textStyle, styles.abs, { lineHeight }, outgoing]}>{prev}</Animated.Text>
      )}
      <Animated.Text style={[textStyle, styles.abs, { lineHeight }, incoming]}>{cur}</Animated.Text>
    </View>
  );
}

type Props = {
  /** already formatted, e.g. "72.5" or "12" */
  value: string;
  /** numeric value, used only to decide roll direction */
  numeric: number;
  textStyle: StyleProp<TextStyle>;
  lineHeight: number;
};

/** Odometer-style number. Only changed characters roll. Use tabular numerals in textStyle. */
export function RollingNumber({ value, numeric, textStyle, lineHeight }: Props) {
  const last = React.useRef(numeric);
  const dir = React.useRef<1 | -1>(1);
  if (numeric !== last.current) {
    dir.current = numeric > last.current ? 1 : -1;
    last.current = numeric;
  }
  const chars = value.split('');
  return (
    <View style={styles.row} accessible accessibilityRole="adjustable" accessibilityValue={{ text: value }}>
      {chars.map((ch, i) => (
        // key by distance from the right so ones/tens digits keep identity when length changes
        <Glyph key={chars.length - i} ch={ch} dir={dir.current} lineHeight={lineHeight} textStyle={textStyle} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  sizer: { opacity: 0 },
  abs: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
});
