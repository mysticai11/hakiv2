import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { formatElapsedClock } from '../../domain/formatters';
import { computeSessionElapsedSeconds } from '../../domain/timers';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';

export interface LiveSessionClockProps {
  /** Compact inline variant (workout header, Hero meta line). */
  readonly compact?: boolean;
  /** Recessed bottom-dock capsule variant (`14 sp` mono + `6 dp` pip / hollow paused ring). */
  readonly variant?: 'inline' | 'capsule';
  /** Optional override font size. */
  readonly fontSize?: number;
}

/**
 * Isolated Timestamp-Driven Session Clock (HAKI 2026):
 * - Subscribes solely to `activeSession` timestamp fields + `AppState` foreground resync.
 * - Live state: `6 dp` solid `accent.ember` LED pip.
 * - Paused state: `6 dp` hollow `1.5 px` `accent.ember` ring (zero tacky halo/glow).
 * - Never triggers parent screen re-renders on 1-second ticks.
 */
export const LiveSessionClock = React.memo(function LiveSessionClock({
  compact = false,
  variant = 'inline',
  fontSize,
}: LiveSessionClockProps): React.JSX.Element | null {
  const tokens = useTheme();
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const [elapsedSec, setElapsedSec] = useState<number>(() =>
    activeSession ? computeSessionElapsedSeconds(activeSession, Date.now()) : 0
  );

  useEffect(() => {
    if (!activeSession) {
      setElapsedSec(0);
      return undefined;
    }

    const syncNow = (): void => {
      setElapsedSec(computeSessionElapsedSeconds(activeSession, Date.now()));
    };

    syncNow();
    if (activeSession.isPaused) return undefined;

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') syncNow();
    });

    const interval = setInterval(syncNow, 1000);
    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [activeSession]);

  if (!activeSession) return null;

  const isPaused = Boolean(activeSession.isPaused);
  const resolvedSize =
    fontSize ??
    (variant === 'capsule'
      ? 14
      : compact
        ? tokens.typography.size.caption
        : tokens.typography.size.body);

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.pip,
          isPaused
            ? {
                backgroundColor: 'transparent',
                borderColor: tokens.color.accent.ember,
                borderWidth: 1.5,
              }
            : {
                backgroundColor: tokens.color.accent.ember,
              },
        ]}
      />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={variant === 'capsule' ? 1.25 : undefined}
        style={[
          styles.timeText,
          {
            color: tokens.color.text.primary,
            fontSize: resolvedSize,
            fontFamily: tokens.typography.family.monoBold,
            fontWeight: tokens.typography.weight.bold,
          },
        ]}
      >
        {formatElapsedClock(elapsedSec)}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pip: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  timeText: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
