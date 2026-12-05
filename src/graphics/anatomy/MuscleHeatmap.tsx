import React, { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { CANONICAL_MUSCLE_ORDER } from '../../domain/exercises/catalog';
import { formatMuscleLabel, formatSetCount } from '../../domain/formatters';
import type { CanonicalMuscleId, MuscleTargetMap } from '../../domain/types';
import { useTheme } from '../../theme/ThemeProvider';
import { SegmentedControl } from '../../ui/primitives/SegmentedControl';

export interface MuscleHeatmapProps {
  readonly muscleSets: Readonly<Partial<Record<CanonicalMuscleId, number>>>;
  readonly targets?: MuscleTargetMap | null;
  readonly title?: string;
  readonly subtitle?: string;
  readonly compact?: boolean;
}

type AnatomySide = 'front' | 'back';

/**
 * Single Canonical Front/Back Anatomical Muscle Heatmap + 2-Column Progress Grid:
 * - Target-linked color ramp ONLY where weekly targets are defined (> 0); neutral activity tint otherwise.
 * - Proper singular/plural `"1 set"` via `formatSetCount`.
 * - Responsive 2-column (or 3-column on >= 600dp foldables/tablets) grid with zero clipped chips.
 * - Full Dark & Light theme parity.
 */
export function MuscleHeatmap({
  muscleSets,
  targets,
  title = 'Muscle distribution',
  subtitle = 'Completed working sets',
  compact = false,
}: MuscleHeatmapProps): React.JSX.Element {
  const tokens = useTheme();
  const { width } = useWindowDimensions();
  const [side, setSide] = useState<AnatomySide>('front');

  const isWide = width >= 600;

  const getFillForMuscle = (muscle: CanonicalMuscleId): string => {
    const sets = muscleSets[muscle] ?? 0;
    if (sets <= 0) return tokens.color.chart.anatomyBase;

    const target = targets?.[muscle] ?? 0;
    if (target > 0) {
      const ratio = sets / target;
      if (ratio >= 1) return tokens.color.chart.heatTarget;
      if (ratio >= 0.65) return tokens.color.chart.heatHigh;
      if (ratio >= 0.35) return tokens.color.chart.heatMid;
      return tokens.color.chart.heatLow;
    }

    // No explicit weekly target configured -> clean volume-based stepped ramp
    if (sets >= 10) return tokens.color.chart.heatHigh;
    if (sets >= 5) return tokens.color.chart.heatMid;
    return tokens.color.chart.heatLow;
  };

  const rows = CANONICAL_MUSCLE_ORDER.map((id) => ({
    id,
    label: formatMuscleLabel(id),
    done: muscleSets[id] ?? 0,
    target: targets?.[id] ?? 0,
  })).filter((r) => r.done > 0 || r.target > 0);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tokens.color.bg.card,
          borderColor: tokens.color.border.hairline,
          borderRadius: tokens.radius.card,
          borderCurve: 'continuous',
          boxShadow: tokens.shadow.card,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text
            style={[
              styles.title,
              {
                color: tokens.color.text.primary,
                fontSize: tokens.typography.size.body,
                fontFamily: tokens.typography.family.heading,
              },
            ]}
          >
            {title}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.color.text.secondary }]}>
            {subtitle}
          </Text>
        </View>
        <View style={styles.sideToggle}>
          <SegmentedControl<AnatomySide>
            compact
            value={side}
            onChange={setSide}
            options={[
              { value: 'front', label: 'Front' },
              { value: 'back', label: 'Back' },
            ]}
          />
        </View>
      </View>

      {/* Canonical Anatomical Silhouette */}
      <View
        style={[
          styles.figureWell,
          {
            backgroundColor: tokens.color.bg.well,
            borderColor: tokens.color.border.hairline,
            borderRadius: tokens.radius.md,
          },
        ]}
      >
        <Svg width={compact ? 140 : 172} height={compact ? 190 : 228} viewBox="0 0 180 240">
          {/* Head & Neck */}
          <Circle
            cx="90"
            cy="22"
            r="14"
            fill={tokens.color.chart.anatomyBase}
            stroke={tokens.color.chart.anatomyOutline}
            strokeWidth={1.5}
          />
          <Rect
            x="83"
            y="36"
            width="14"
            height="10"
            rx="4"
            fill={tokens.color.chart.anatomyBase}
          />

          {side === 'front' ? (
            <>
              {/* Shoulders (Front Delts) */}
              <Path
                d="M 48 52 Q 58 44 68 50 L 64 72 Q 52 72 46 64 Z"
                fill={getFillForMuscle('shoulders')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Path
                d="M 132 52 Q 122 44 112 50 L 116 72 Q 128 72 134 64 Z"
                fill={getFillForMuscle('shoulders')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Chest (Pecs) */}
              <Path
                d="M 66 50 L 89 50 L 89 78 Q 74 82 64 72 Z"
                fill={getFillForMuscle('chest')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Path
                d="M 114 50 L 91 50 L 91 78 Q 106 82 116 72 Z"
                fill={getFillForMuscle('chest')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Biceps */}
              <Rect
                x="44"
                y="70"
                width="14"
                height="34"
                rx="7"
                fill={getFillForMuscle('biceps')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Rect
                x="122"
                y="70"
                width="14"
                height="34"
                rx="7"
                fill={getFillForMuscle('biceps')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Forearms */}
              <Rect x="42" y="106" width="12" height="30" rx="6" fill={tokens.color.chart.anatomyBase} />
              <Rect x="126" y="106" width="12" height="30" rx="6" fill={tokens.color.chart.anatomyBase} />
              {/* Core */}
              <Rect
                x="69"
                y="82"
                width="42"
                height="44"
                rx="8"
                fill={getFillForMuscle('core')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Quads */}
              <Path
                d="M 65 130 L 88 130 L 85 182 Q 74 186 64 176 Z"
                fill={getFillForMuscle('quads')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Path
                d="M 92 130 L 115 130 L 116 176 Q 106 186 95 182 Z"
                fill={getFillForMuscle('quads')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Calves (Front Shins) */}
              <Rect
                x="67"
                y="186"
                width="16"
                height="42"
                rx="7"
                fill={getFillForMuscle('calves')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Rect
                x="97"
                y="186"
                width="16"
                height="42"
                rx="7"
                fill={getFillForMuscle('calves')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
            </>
          ) : (
            <>
              {/* Rear Delts / Shoulders */}
              <Path
                d="M 48 52 Q 58 44 68 50 L 64 70 Q 52 70 46 64 Z"
                fill={getFillForMuscle('shoulders')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Path
                d="M 132 52 Q 122 44 112 50 L 116 70 Q 128 70 134 64 Z"
                fill={getFillForMuscle('shoulders')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Upper & Mid Back / Lats */}
              <Path
                d="M 66 48 L 114 48 L 112 114 L 68 114 Z"
                fill={getFillForMuscle('back')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Triceps */}
              <Rect
                x="44"
                y="70"
                width="14"
                height="34"
                rx="7"
                fill={getFillForMuscle('triceps')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Rect
                x="122"
                y="70"
                width="14"
                height="34"
                rx="7"
                fill={getFillForMuscle('triceps')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Forearms */}
              <Rect x="42" y="106" width="12" height="30" rx="6" fill={tokens.color.chart.anatomyBase} />
              <Rect x="126" y="106" width="12" height="30" rx="6" fill={tokens.color.chart.anatomyBase} />
              {/* Glutes */}
              <Rect
                x="65"
                y="116"
                width="50"
                height="26"
                rx="11"
                fill={getFillForMuscle('glutes')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Hamstrings */}
              <Rect
                x="65"
                y="144"
                width="22"
                height="40"
                rx="8"
                fill={getFillForMuscle('hamstrings')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Rect
                x="93"
                y="144"
                width="22"
                height="40"
                rx="8"
                fill={getFillForMuscle('hamstrings')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              {/* Calves */}
              <Rect
                x="67"
                y="188"
                width="16"
                height="40"
                rx="7"
                fill={getFillForMuscle('calves')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
              <Rect
                x="97"
                y="188"
                width="16"
                height="40"
                rx="7"
                fill={getFillForMuscle('calves')}
                stroke={tokens.color.chart.anatomyOutline}
                strokeWidth={1.2}
              />
            </>
          )}
        </Svg>
      </View>

      {/* 2-Column (or 3-Column Wide) Progress Grid */}
      {!compact && rows.length > 0 && (
        <View style={styles.grid}>
          {rows.map((row) => {
            const hasTarget = row.target > 0;
            const pct = hasTarget
              ? Math.min(100, Math.round((row.done / row.target) * 100))
              : Math.min(100, Math.round((row.done / 12) * 100));
            return (
              <View
                key={row.id}
                style={[
                  styles.gridCell,
                  {
                    width: isWide ? '31.5%' : '48%',
                    backgroundColor: tokens.color.bg.well,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <View style={styles.cellTop}>
                  <Text
                    numberOfLines={1}
                    style={[styles.cellName, { color: tokens.color.text.primary }]}
                  >
                    {row.label}
                  </Text>
                  <Text
                    style={[
                      styles.cellCount,
                      {
                        color:
                          hasTarget && row.done >= row.target
                            ? tokens.color.accent.ember
                            : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {hasTarget ? `${row.done}/${row.target}` : formatSetCount(row.done)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.barTrack,
                    { backgroundColor: tokens.color.bg.card, borderRadius: tokens.radius.full },
                  ]}
                >
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${pct}%`,
                        backgroundColor:
                          hasTarget && row.done >= row.target
                            ? tokens.color.accent.ember
                            : tokens.color.chart.heatMid,
                        borderRadius: tokens.radius.full,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 12,
  },
  sideToggle: {
    width: 132,
  },
  figureWell: {
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  gridCell: {
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  cellTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  cellName: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  cellCount: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: 4,
  },
});
