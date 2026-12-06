import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatLoadNumber } from '../../domain/formatters';
import { computeBarbellPlates, getPlateHeightRatio } from '../../domain/plates';
import type { WeightUnit } from '../../domain/types';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import type { HakiTokens } from '../../theme/tokens';
import { Button } from '../primitives/Button';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface PlateCalculatorSheetProps {
  readonly visible: boolean;
  readonly exerciseName: string;
  readonly targetWeightKg: number | null;
  readonly prevWeightKg?: number | null;
  readonly unit: WeightUnit;
  readonly onClose: () => void;
}

export interface IpfPlateSwatch {
  readonly bg: string;
  readonly ink: string;
  readonly border: string;
}

export function getIpfPlateSwatch(
  weight: number,
  unit: WeightUnit,
  tokens: HakiTokens
): IpfPlateSwatch {
  const lightTextOnSolid =
    tokens.mode === 'dark' ? tokens.color.text.primary : tokens.color.text.inverse;
  const darkTextOnLight =
    tokens.mode === 'dark' ? tokens.color.text.inverse : tokens.color.text.primary;
  const p = tokens.color.plates;

  const normalized = unit === 'lb' ? weight / 2.20462 : weight;
  if (normalized >= 24) {
    return { bg: p.p25, ink: lightTextOnSolid, border: p.p25 };
  }
  if (normalized >= 19) {
    return { bg: p.p20, ink: lightTextOnSolid, border: p.p20 };
  }
  if (normalized >= 14) {
    return { bg: p.p15, ink: darkTextOnLight, border: p.p15 };
  }
  if (normalized >= 9) {
    return { bg: p.p10, ink: lightTextOnSolid, border: p.p10 };
  }
  if (normalized >= 4.2) {
    return { bg: p.p5, ink: darkTextOnLight, border: p.p5Border };
  }
  if (normalized >= 2) {
    return { bg: p.p2_5, ink: lightTextOnSolid, border: p.p2_5 };
  }
  return { bg: p.p1_25, ink: lightTextOnSolid, border: p.p1_25 };
}

/**
 * Core 5 `[Core5]` On-Demand Barbell Plate Calculator Sheet (`D1` + IPF Calibrated Colors):
 * Renders authentic competition IPF plate colors on the barbell sleeve, subtle changed-plate
 * markers vs. the prior session, and calm sentence-case typography (>= 12 sp floor).
 */
export function PlateCalculatorSheet({
  visible,
  exerciseName,
  targetWeightKg,
  prevWeightKg = null,
  unit,
  onClose,
}: PlateCalculatorSheetProps): React.JSX.Element {
  const tokens = useTheme();
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);

  const solution = useMemo(
    () =>
      computeBarbellPlates(targetWeightKg, {
        unit,
        barWeightKg,
        plateInventoryKg: availablePlatesKg,
        prevWeightKg,
      }),
    [targetWeightKg, unit, barWeightKg, availablePlatesKg, prevWeightKg]
  );

  return (
    <SheetScaffold
      visible={visible}
      title="Barbell Plate Loading"
      subtitle={exerciseName}
      onClose={onClose}
      footer={<Button label="Done" tier="secondary" fullWidth onPress={onClose} />}
    >
      <View style={styles.stack}>
        <View
          style={[
            styles.summaryBox,
            {
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          <View style={styles.summaryRow}>
            <Text
              style={[
                styles.labelText,
                { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
              ]}
            >
              Target load
            </Text>
            <Text
              style={[
                styles.heroValue,
                { color: tokens.color.text.primary, fontFamily: tokens.typography.family.monoBold },
              ]}
            >
              {targetWeightKg && targetWeightKg > 0
                ? `${formatLoadNumber(targetWeightKg, unit)} ${unit}`
                : `${solution.displayBarWeight} ${unit}`}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text
              style={[
                styles.labelText,
                { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
              ]}
            >
              {`Per side (${solution.displayBarWeight} ${unit} bar)`}
            </Text>
            <Text
              style={[
                styles.subValue,
                { color: tokens.color.accent.ember, fontFamily: tokens.typography.family.monoBold },
              ]}
            >
              {solution.isBarOnly
                ? 'Empty bar'
                : `${solution.displayPerSideWeight} ${unit}/side`}
            </Text>
          </View>
        </View>

        {/* Visual IPF-Calibrated Barbell Sleeve */}
        <View
          style={[
            styles.sleeveCard,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <View style={styles.sleeveDiagram}>
            <View style={[styles.barShaft, { backgroundColor: tokens.color.plates.bar }]} />
            <View style={[styles.barCollar, { backgroundColor: tokens.color.plates.collar }]} />
            <View style={styles.disksRow}>
              {solution.displaySleeveDisks.length === 0 ? (
                <Text
                  style={[
                    styles.emptyText,
                    { color: tokens.color.text.muted, fontFamily: tokens.typography.family.body },
                  ]}
                >
                  No plates needed
                </Text>
              ) : (
                solution.displaySleeveDisks.map((disk, idx) => {
                  const h = Math.round(82 * getPlateHeightRatio(disk.weight, unit));
                  const swatch = getIpfPlateSwatch(disk.weight, unit, tokens);
                  return (
                    <View key={`${disk.weight}_${idx}`} style={styles.diskColumn}>
                      <View
                        style={[
                          styles.diskPill,
                          {
                            height: h,
                            backgroundColor: swatch.bg,
                            borderColor: disk.isChanged ? tokens.color.accent.ember : swatch.border,
                            borderWidth: disk.isChanged ? 2 : 1,
                          },
                        ]}
                      >
                        <Text
                          maxFontSizeMultiplier={1.2}
                          style={[
                            styles.diskText,
                            {
                              color: swatch.ink,
                              fontFamily: tokens.typography.family.monoBold,
                            },
                          ]}
                        >
                          {String(disk.weight)}
                        </Text>
                      </View>
                      {disk.isChanged && (
                        <View
                          accessibilityLabel="Added since last session"
                          style={[styles.changedPip, { backgroundColor: tokens.color.accent.ember }]}
                        />
                      )}
                    </View>
                  );
                })
              )}
            </View>
          </View>
        </View>

        {/* Per-side itemized breakdown */}
        <View
          style={[
            styles.listBox,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          {solution.isBarOnly ? (
            <Text
              style={[
                styles.listItemText,
                { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
              ]}
            >
              {`Empty ${solution.displayBarWeight} ${unit} barbell — load 0 plates per side.`}
            </Text>
          ) : (
            solution.displayPerSide.map((piece, index) => {
              const swatch = getIpfPlateSwatch(piece.weight, unit, tokens);
              return (
                <View
                  key={piece.weight}
                  style={[
                    styles.listRow,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: tokens.color.border.hairline,
                      paddingTop: 10,
                    },
                  ]}
                >
                  <View style={styles.listLeft}>
                    <View
                      style={[
                        styles.swatchDot,
                        {
                          backgroundColor: swatch.bg,
                          borderColor: swatch.border,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.listItemText,
                        { color: tokens.color.text.primary, fontFamily: tokens.typography.family.monoBold },
                      ]}
                    >
                      {`${piece.count} × ${piece.weight} ${unit}`}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.listSideText,
                      { color: tokens.color.text.muted, fontFamily: tokens.typography.family.body },
                    ]}
                  >
                    per side
                  </Text>
                </View>
              );
            })
          )}

          {!solution.isExact && solution.displayRemainder > 0 && (
            <Text
              style={[
                styles.remainderNote,
                { color: tokens.color.semantic.warning, fontFamily: tokens.typography.family.body },
              ]}
            >
              {`Nearest loadable: ${solution.displayLoadableWeight} ${unit} (${solution.displayRemainder} ${unit} remainder with current rack plates).`}
            </Text>
          )}
        </View>
      </View>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  summaryBox: {
    padding: 16,
    gap: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  labelText: {
    fontSize: 14,
    includeFontPadding: false,
  },
  heroValue: {
    fontSize: 22,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  subValue: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  sleeveCard: {
    padding: 18,
    minHeight: 118,
    justifyContent: 'center',
  },
  sleeveDiagram: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  barShaft: {
    width: 34,
    height: 10,
    borderRadius: 4,
  },
  barCollar: {
    width: 10,
    height: 30,
    borderRadius: 3,
  },
  disksRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  diskColumn: {
    alignItems: 'center',
    gap: 4,
  },
  diskPill: {
    minWidth: 34,
    paddingHorizontal: 6,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diskText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  changedPip: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  emptyText: {
    fontSize: 14,
  },
  listBox: {
    padding: 16,
    gap: 10,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
  },
  listItemText: {
    fontSize: 15,
    includeFontPadding: false,
  },
  listSideText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  remainderNote: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
  },
});
