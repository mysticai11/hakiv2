import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Press, RollingNumber, haptic, press, stepLoad, formatLoad, useHoldRepeat, Unit } from '../motion';

type Props = {
  kg: number; // canonical load in kg
  unit: Unit;
  step: number; // step in the DISPLAY unit (2.5 kg or 5 lb)
  onChange: (kg: number) => void;
};

/** Reference wiring: Press + hold-repeat + rolling digits + unit-safe stepping. Copy the pattern. */
export function WeightStepper({ kg, unit, step, onChange }: Props) {
  const kgRef = React.useRef(kg);
  kgRef.current = kg;

  const stepBy = (dir: 1 | -1) => {
    const next = stepLoad(kgRef.current, dir, unit, step);
    if (next === kgRef.current) return false; // at a limit
    kgRef.current = next;
    onChange(next);
    haptic.tick();
    return true;
  };

  const minus = useHoldRepeat(() => void stepBy(-1), () => kgRef.current > 0);
  const plus = useHoldRepeat(() => void stepBy(1));

  const shown = formatLoad(kg, unit);
  return (
    <View style={styles.row}>
      <Press onPressIn={minus.start} onPressOut={minus.stop} haptics={false} depth={press.button} style={styles.key} accessibilityLabel="Decrease weight">
        <Text style={styles.keyText}>−</Text>
      </Press>
      <RollingNumber value={shown} numeric={Number(shown)} lineHeight={44} textStyle={styles.num} />
      <Press onPressIn={plus.start} onPressOut={plus.stop} haptics={false} depth={press.button} style={styles.key} accessibilityLabel="Increase weight">
        <Text style={styles.keyText}>+</Text>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  key: { width: 56, height: 56, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  keyText: { fontSize: 22 },
  num: { fontSize: 38, fontVariant: ['tabular-nums'] },
});
