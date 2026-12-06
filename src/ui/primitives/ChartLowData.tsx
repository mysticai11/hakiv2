import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from './Button';

export interface ChartLowDataProps {
  readonly title: string;
  readonly currentCount: number;
  readonly minRequired: number;
  /** Left date/label for the permanent 48 dp top readout strip. */
  readonly readoutDate?: string | null;
  /** Primary value (`28 sp` monoBold) for the permanent top readout strip. */
  readonly readoutValue?: string | null;
  /** Optional secondary right-aligned accent metric (e.g., `16 sets`). */
  readonly readoutBadge?: string | null;
  /** Legacy single-string readout fallback. */
  readonly scrubReadout?: string | null;
  readonly isScrubbing?: boolean;
  readonly unitHint?: string;
  readonly children: React.ReactNode;
}

/**
 * HAKI 2026 Borderless Precision Chart Frame (`DESIGN_SYSTEM_2026.md` §7.2):
 * - Zero perimeter card border; plots live directly on `bg.canvas` / recessed `bg.well`.
 * - Permanent `48 dp` top readout strip (Date left + `24 sp` mono value right; `0 px` layout shift).
 * - Compact dashed-axis `<ChartLowData />` frame inside the plot bed (replaces giant bordered boxes).
 */
export function ChartLowData({
  title,
  currentCount,
  minRequired,
  readoutDate,
  readoutValue,
  readoutBadge,
  scrubReadout,
  isScrubbing = false,
  unitHint,
  children,
}: ChartLowDataProps): React.JSX.Element {
  const tokens = useTheme();
  const isLowData = currentCount < minRequired;
  const remaining = Math.max(0, minRequired - currentCount);

  return (
    <View style={styles.root}>
      {/* Title + active date subtitle */}
      <View style={styles.titleRow}>
        <Text
          numberOfLines={1}
          style={[
            styles.titleText,
            {
              color: isScrubbing ? tokens.color.accent.ember : tokens.color.text.muted,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          {readoutDate
            ? `${title} · ${readoutDate}`
            : `${title}${isLowData ? ` · ${currentCount}/${minRequired}` : ''}`}
        </Text>
        {unitHint ? (
          <Text
            style={[
              styles.unitHint,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.medium,
              },
            ]}
          >
            {unitHint}
          </Text>
        ) : null}
      </View>

      {/* Permanent 44 dp top readout strip (0 px vertical shift on scrub) */}
      <View style={styles.readoutStrip}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[
            styles.readoutValue,
            {
              color: isScrubbing ? tokens.color.accent.ember : tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
              fontSize: tokens.typography.size.telemetry,
              lineHeight: tokens.typography.lineHeight.telemetry,
            },
          ]}
        >
          {readoutValue ?? scrubReadout ?? '—'}
        </Text>
        {readoutBadge ? (
          <View
            style={[
              styles.badgePill,
              {
                backgroundColor: isScrubbing
                  ? tokens.color.accent.ember
                  : tokens.color.accent.emberTint,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.readoutBadge,
                {
                  color: isScrubbing
                    ? tokens.color.accent.onEmber
                    : tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {readoutBadge}
            </Text>
          </View>
        ) : null}
      </View>

      {isLowData ? (
        <View
          style={[
            styles.lowDataBed,
            {
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.well,
            },
          ]}
        >
          {/* Compact dashed axis hint lines */}
          <View style={[StyleSheet.absoluteFill, styles.pointerNone]}>
            <Svg width="100%" height="100%" viewBox="0 0 300 96" preserveAspectRatio="none">
              <Line
                x1="12"
                y1="24"
                x2="288"
                y2="24"
                stroke={tokens.color.chart.gridLine}
                strokeWidth={0.75}
                strokeDasharray="4 4"
              />
              <Line
                x1="12"
                y1="48"
                x2="288"
                y2="48"
                stroke={tokens.color.chart.gridLine}
                strokeWidth={0.75}
                strokeDasharray="4 4"
              />
              <Line
                x1="12"
                y1="72"
                x2="288"
                y2="72"
                stroke={tokens.color.chart.gridLine}
                strokeWidth={0.75}
                strokeDasharray="4 4"
              />
            </Svg>
          </View>
          <Text
            style={[
              styles.lowDataTitle,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
              },
            ]}
          >
            Log {remaining} more {remaining === 1 ? 'entry' : 'entries'} to plot trend
          </Text>
        </View>
      ) : (
        children
      )}
    </View>
  );
}

/**
 * 4-State Screen Contract Frame (`Loading -> Error -> Empty -> Content`).
 * Borderless Tier 2 surface styling matching HAKI 2026.
 */
export function ScreenStateFrame({
  status,
  errorMessage,
  emptyTitle,
  emptySubtitle,
  onRetry,
  emptyActionLabel,
  onEmptyAction,
  children,
}: {
  readonly status: 'loading' | 'error' | 'empty' | 'content';
  readonly errorMessage?: string | null;
  readonly emptyTitle?: string;
  readonly emptySubtitle?: string;
  readonly onRetry?: () => void;
  readonly emptyActionLabel?: string;
  readonly onEmptyAction?: () => void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const tokens = useTheme();

  if (status === 'loading') {
    return (
      <View style={styles.stateBox}>
        <View
          style={[
            styles.skeletonBar,
            { backgroundColor: tokens.color.bg.surface1, borderRadius: tokens.radius.card },
          ]}
        />
        <View
          style={[
            styles.skeletonBarShort,
            { backgroundColor: tokens.color.bg.surface1, borderRadius: tokens.radius.md },
          ]}
        />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View
        style={[
          styles.stateCard,
          {
            backgroundColor: tokens.color.bg.surface1,
            borderRadius: tokens.radius.card,
            boxShadow: tokens.shadow.surface,
          },
        ]}
      >
        <Text
          style={[
            styles.stateTitle,
            {
              color: tokens.color.semantic.danger,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.semibold,
            },
          ]}
        >
          Unable to load vault data
        </Text>
        <Text
          style={[
            styles.stateSub,
            {
              color: tokens.color.text.secondary,
              fontFamily: tokens.typography.family.body,
            },
          ]}
        >
          {errorMessage ?? 'Something went wrong while reading local storage.'}
        </Text>
        {onRetry && <Button label="Retry" tier="secondary" onPress={onRetry} />}
      </View>
    );
  }

  if (status === 'empty') {
    return (
      <View
        style={[
          styles.stateCard,
          {
            backgroundColor: tokens.color.bg.surface1,
            borderRadius: tokens.radius.card,
            boxShadow: tokens.shadow.surface,
          },
        ]}
      >
        <Text
          style={[
            styles.stateTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.semibold,
            },
          ]}
        >
          {emptyTitle ?? 'Nothing logged yet'}
        </Text>
        {emptySubtitle && (
          <Text
            style={[
              styles.stateSub,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
              },
            ]}
          >
            {emptySubtitle}
          </Text>
        )}
        {emptyActionLabel && onEmptyAction && (
          <Button label={emptyActionLabel} tier="primary" onPress={onEmptyAction} />
        )}
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  root: {
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: 0.2,
    includeFontPadding: false,
  },
  unitHint: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  readoutStrip: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  readoutValue: {
    flex: 1,
    minWidth: 0,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  badgePill: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readoutBadge: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  pointerNone: {
    pointerEvents: 'none',
  },
  lowDataBed: {
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  lowDataTitle: {
    fontSize: 13,
    textAlign: 'center',
    includeFontPadding: false,
  },
  stateBox: {
    gap: 12,
    padding: 20,
  },
  skeletonBar: {
    height: 120,
  },
  skeletonBarShort: {
    height: 64,
  },
  stateCard: {
    padding: 20,
    margin: 20,
    gap: 10,
    alignItems: 'flex-start',
  },
  stateTitle: {
    fontSize: 16,
    includeFontPadding: false,
  },
  stateSub: {
    fontSize: 14,
    lineHeight: 20,
  },
});
