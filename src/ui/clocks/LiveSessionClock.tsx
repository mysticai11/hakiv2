import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { formatElapsedClock } from '../../domain/formatters';
import { computeSessionElapsedSeconds } from '../../domain/timers';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';

export interface LiveSessionClockProps {
  readonly showStatusDot?: boolean;
  readonly fontSize?: number;
  readonly compact?: boolean;
}

/**
 * Isolated Leaf Elapsed Session Clock:
 * - Subscribes ONLY to persisted timestamps (`startedAtMs`, `isPaused`, `pausedAtMs`, `accumulatedPausedMs`).
 * - Re-syncs immediately on React Native `AppState` `'active'` transitions (never freezes at 00:08 / 00:11).
 * - Zero parent screen re-renders when ticking.
 */
export const LiveSessionClock = React.memo(function LiveSessionClock({
  showStatusDot = true,
  fontSize,
  compact = false,
}: LiveSessionClockProps): React.JSX.Element | null {
  const tokens = useTheme();
  const startedAtMs = useActiveSessionStore((s) => s.activeSession?.startedAtMs ?? null);
  const isPaused = useActiveSessionStore((s) => s.activeSession?.isPaused ?? false);
  const pausedAtMs = useActiveSessionStore((s) => s.activeSession?.pausedAtMs ?? null);
  const accumulatedPausedMs = useActiveSessionStore(
    (s) => s.activeSession?.accumulatedPausedMs ?? 0
  );

  const [elapsedSec, setElapsedSec] = useState<number>(() =>
    startedAtMs === null
      ? 0
      : computeSessionElapsedSeconds(
          { startedAtMs, isPaused, pausedAtMs, accumulatedPausedMs },
          Date.now()
        )
  );

  useEffect(() => {
    if (startedAtMs === null) return undefined;

    const sync = (): void => {
      setElapsedSec(
        computeSessionElapsedSeconds(
          { startedAtMs, isPaused, pausedAtMs, accumulatedPausedMs },
          Date.now()
        )
      );
    };

    sync();

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });

    if (isPaused) {
      return () => appStateSub.remove();
    }

    const interval = setInterval(sync, 1000);
    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [startedAtMs, isPaused, pausedAtMs, accumulatedPausedMs]);

  if (startedAtMs === null) return null;

  return (
    <View style={styles.row}>
      {showStatusDot && (
        <View
          style={[
            styles.dot,
            {
              backgroundColor: isPaused
                ? tokens.color.accent.paused
                : tokens.color.accent.live,
            },
          ]}
        />
      )}
      <Text
        numberOfLines={1}
        style={[
          styles.clockText,
          {
            color: isPaused ? tokens.color.accent.paused : tokens.color.text.primary,
            fontSize: fontSize ?? (compact ? tokens.typography.size.caption : tokens.typography.size.meta),
            fontFamily: tokens.typography.family.mono,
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
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  clockText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
