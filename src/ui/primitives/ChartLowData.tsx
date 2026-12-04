import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from './Button';

export interface ChartLowDataProps {
  readonly title: string;
  readonly currentCount: number;
  readonly minRequired: number;
  readonly scrubReadout?: string | null;
  readonly unitHint?: string;
  readonly children: React.ReactNode;
}

/**
 * Chart frame with per-chart low-data threshold and permanently reserved scrub readout slot
 * (prevents vertical layout jitter when scrubbing charts in Stage 5).
 */
export function ChartLowData({
  title,
  currentCount,
  minRequired,
  scrubReadout,
  unitHint,
  children,
}: ChartLowDataProps): React.JSX.Element {
  const tokens = useTheme();
  const isLowData = currentCount < minRequired;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tokens.color.bg.card,
          borderColor: tokens.color.border.hairline,
          borderRadius: tokens.radius.card,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.title,
            { color: tokens.color.text.primary, fontSize: tokens.typography.size.meta },
          ]}
        >
          {title}
        </Text>
        <View style={styles.readoutSlot}>
          <Text
            numberOfLines={1}
            style={[
              styles.readout,
              {
                color: scrubReadout ? tokens.color.accent.ember : tokens.color.text.muted,
                fontSize: tokens.typography.size.caption,
                fontFamily: tokens.typography.family.mono,
              },
            ]}
          >
            {scrubReadout ?? unitHint ?? ' '}
          </Text>
        </View>
      </View>

      {isLowData ? (
        <View
          style={[
            styles.lowDataBox,
            {
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.md,
              borderColor: tokens.color.border.hairline,
            },
          ]}
        >
          <Text
            style={[
              styles.lowDataTitle,
              { color: tokens.color.text.primary, fontSize: tokens.typography.size.meta },
            ]}
          >
            Log {minRequired - currentCount} more {minRequired - currentCount === 1 ? 'entry' : 'entries'} to unlock trend
          </Text>
          <Text
            style={[
              styles.lowDataSub,
              {
                color: tokens.color.text.muted,
                fontSize: tokens.typography.size.caption,
                fontFamily: tokens.typography.family.mono,
              },
            ]}
          >
            {currentCount}/{minRequired} recorded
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
            { backgroundColor: tokens.color.bg.card, borderRadius: tokens.radius.card },
          ]}
        />
        <View
          style={[
            styles.skeletonBarShort,
            { backgroundColor: tokens.color.bg.card, borderRadius: tokens.radius.md },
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
            backgroundColor: tokens.color.bg.card,
            borderColor: tokens.color.control.destructiveBorder,
            borderRadius: tokens.radius.card,
          },
        ]}
      >
        <Text style={[styles.stateTitle, { color: tokens.color.text.primary }]}>
          Unable to load vault data
        </Text>
        <Text style={[styles.stateSub, { color: tokens.color.text.secondary }]}>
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
            backgroundColor: tokens.color.bg.card,
            borderColor: tokens.color.border.hairline,
            borderRadius: tokens.radius.card,
          },
        ]}
      >
        <Text style={[styles.stateTitle, { color: tokens.color.text.primary }]}>
          {emptyTitle ?? 'Nothing logged yet'}
        </Text>
        {emptySubtitle && (
          <Text style={[styles.stateSub, { color: tokens.color.text.secondary }]}>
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
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
  readoutSlot: {
    minHeight: 18,
    minWidth: 64,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  readout: {
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
  lowDataBox: {
    borderWidth: 1,
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 4,
  },
  lowDataTitle: {
    fontWeight: '500',
    textAlign: 'center',
  },
  lowDataSub: {
    fontVariant: ['tabular-nums'],
  },
  stateBox: {
    gap: 12,
    padding: 16,
  },
  skeletonBar: {
    height: 120,
  },
  skeletonBarShort: {
    height: 64,
  },
  stateCard: {
    borderWidth: 1,
    padding: 20,
    margin: 16,
    gap: 10,
    alignItems: 'flex-start',
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  stateSub: {
    fontSize: 14,
  },
});
