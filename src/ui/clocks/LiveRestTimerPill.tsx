import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatRest } from '../../domain/formatters';
import { computeRestTimerSnapshot } from '../../domain/timers';
import { playRestCompleteCue } from '../../native/audio';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * Isolated Compact Active Rest-Timer Pill:
 * - Anchors cleanly above keypad or bottom nav bar.
 * - Subscribes solely to persisted `restTimer` timestamp state + `AppState` foreground resync.
 * - Fires single causal double-pulse haptic + optional audio cue on expiry transition.
 */
export const LiveRestTimerPill = React.memo(function LiveRestTimerPill(): React.JSX.Element | null {
  const tokens = useTheme();
  const restTimer = useActiveSessionStore((s) => s.restTimer);
  const adjustRest = useActiveSessionStore((s) => s.adjustRest);
  const dismissRest = useActiveSessionStore((s) => s.dismissRest);

  const [snapshot, setSnapshot] = useState(() => computeRestTimerSnapshot(restTimer, Date.now()));
  const firedExpiryRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = (): void => {
      const next = computeRestTimerSnapshot(restTimer, Date.now());
      setSnapshot(next);
      if (next.status === 'expired' && next.endsAtMs !== null && firedExpiryRef.current !== next.endsAtMs) {
        firedExpiryRef.current = next.endsAtMs;
        haptics.restComplete();
        void playRestCompleteCue();
      }
    };

    sync();
    if (restTimer.acknowledged || restTimer.endsAtMs === null) return undefined;

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });

    const id = setInterval(sync, 500);
    return () => {
      clearInterval(id);
      appSub.remove();
    };
  }, [restTimer]);

  if (snapshot.status === 'idle') return null;

  const isExpired = snapshot.status === 'expired';

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.pill,
        {
          backgroundColor: tokens.color.bg.card,
          borderColor: isExpired ? tokens.color.border.accent : tokens.color.border.strong,
          borderRadius: tokens.radius.md,
        },
      ]}
    >
      <View
        style={[
          styles.progressLine,
          {
            width: `${snapshot.progressPct}%`,
            backgroundColor: tokens.color.accent.ember,
          },
        ]}
      />

      <View style={styles.contentRow}>
        <View style={styles.leftMeta}>
          <View
            style={[
              styles.dot,
              { backgroundColor: tokens.color.accent.ember },
            ]}
          />
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              {
                color: isExpired ? tokens.color.accent.ember : tokens.color.text.secondary,
                fontSize: tokens.typography.size.caption,
              },
            ]}
          >
            {isExpired ? 'Rest complete' : 'Rest'}
          </Text>
          {!isExpired && (
            <Text
              style={[
                styles.countdown,
                {
                  color: tokens.color.text.primary,
                  fontSize: tokens.typography.size.body,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {formatRest(snapshot.remainingSeconds)}
            </Text>
          )}
        </View>

        <View style={styles.actions}>
          {!isExpired && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Subtract 15 seconds"
                hitSlop={6}
                onPress={() => {
                  haptics.lightTick();
                  void adjustRest(-15);
                }}
                style={styles.actionBtn}
              >
                <Text
                  style={[
                    styles.actionMono,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  −15s
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add 15 seconds"
                hitSlop={6}
                onPress={() => {
                  haptics.lightTick();
                  void adjustRest(15);
                }}
                style={styles.actionBtn}
              >
                <Text
                  style={[
                    styles.actionMono,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  +15s
                </Text>
              </Pressable>
            </>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isExpired ? 'Dismiss rest notification' : 'Skip rest timer'}
            hitSlop={6}
            onPress={() => {
              haptics.lightTick();
              void dismissRest();
            }}
            style={styles.actionBtn}
          >
            <Text
              style={[
                styles.skipText,
                { color: tokens.color.text.primary },
              ]}
            >
              {isExpired ? 'Dismiss' : 'Skip'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  pill: {
    marginHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  progressLine: {
    height: 2,
  },
  contentRow: {
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontWeight: '600',
  },
  countdown: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtn: {
    minWidth: 44,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  actionMono: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
