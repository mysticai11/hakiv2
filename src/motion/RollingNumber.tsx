import React from 'react';
import { type StyleProp, StyleSheet, Text, type TextStyle, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { dur, spring } from './tokens';

interface GlyphProps {
  readonly ch: string;
  readonly dir: 1 | -1;
  readonly lineHeight: number;
  readonly textStyle: StyleProp<TextStyle>;
  readonly reducedMotion: boolean;
}

/**
 * Single character drum. Only changed columns roll vertically via `spring.drum`;
 * instant under Reduce Motion. Guarantees `prev` always clears cleanly (both via spring callback
 * and safety fallback timer) so digits never double/ghost during rapid stepping.
 */
function Glyph({ ch, dir, lineHeight, textStyle, reducedMotion }: GlyphProps) {
  const [cur, setCur] = React.useState(ch);
  const [prev, setPrev] = React.useState<string | null>(null);
  const p = useSharedValue(1);
  const d = useSharedValue<number>(dir);

  React.useEffect(() => {
    if (ch === cur) return;
    if (reducedMotion) {
      setPrev(null);
      setCur(ch);
      p.value = 1;
      return;
    }
    d.value = dir;
    setPrev(cur);
    setCur(ch);
    p.value = 0;
    p.value = withSpring(1, spring.drum, (finished) => {
      'worklet';
      if (finished) {
        scheduleOnRN(setPrev, null);
      }
    });
    const fallbackTimer = setTimeout(() => {
      setPrev(null);
    }, dur.slow);
    return () => clearTimeout(fallbackTimer);
  }, [ch, cur, dir, d, p, reducedMotion]);

  const incoming = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.15),
    transform: [{ translateY: (1 - p.value) * lineHeight * d.value }],
  }));

  const outgoing = useAnimatedStyle(() => ({
    opacity: p.value >= 0.94 ? 0 : Math.max(0, 1 - p.value * 1.18),
    transform: [{ translateY: -p.value * lineHeight * d.value }],
  }));

  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      <Text style={[textStyle, styles.sizer, { lineHeight }]}>{cur}</Text>
      {prev !== null ? (
        <Animated.Text pointerEvents="none" style={[textStyle, styles.abs, { lineHeight }, outgoing]}>
          {prev}
        </Animated.Text>
      ) : null}
      <Animated.Text pointerEvents="none" style={[textStyle, styles.abs, { lineHeight }, incoming]}>
        {cur}
      </Animated.Text>
    </View>
  );
}

export interface RollingNumberProps {
  /** Pre-formatted display string, e.g. "72.5" or "12" or "01:30". */
  readonly value: string;
  /** Numeric value used strictly to determine upward (+1) vs downward (-1) roll direction. */
  readonly numeric: number;
  readonly textStyle: StyleProp<TextStyle>;
  readonly lineHeight: number;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
}

/**
 * Odometer-style rolling number using right-anchored keys so changing digit counts
 * (9 -> 10) keeps ones/tens columns anchored cleanly.
 */
export function RollingNumber({
  value,
  numeric,
  textStyle,
  lineHeight,
  testID,
  accessibilityLabel,
}: RollingNumberProps): React.JSX.Element {
  const reducedMotion = Boolean(useReducedMotion());
  const lastRef = React.useRef(numeric);
  const dirRef = React.useRef<1 | -1>(1);

  if (numeric !== lastRef.current) {
    dirRef.current = numeric > lastRef.current ? 1 : -1;
    lastRef.current = numeric;
  }

  const chars = value.split('');

  return (
    <View
      testID={testID}
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? value}
      accessibilityValue={{ text: value }}
    >
      {chars.map((ch, i) => (
        <Glyph
          key={chars.length - i}
          ch={ch}
          dir={dirRef.current}
          lineHeight={lineHeight}
          textStyle={textStyle}
          reducedMotion={reducedMotion}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizer: {
    opacity: 0,
  },
  abs: {
    position: 'absolute',
    start: 0,
    end: 0,
    textAlign: 'center',
  },
});
