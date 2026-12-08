import React from 'react';
import { formatElapsedClock } from '../domain/formatters';

export interface RestTimerState {
  readonly running: boolean;
  readonly remaining: number;
  readonly total: number;
  /** 0..1 for a progress ring */
  readonly progress: number;
  readonly start: (seconds?: number) => void;
  readonly add: (seconds: number) => void;
  readonly cancel: () => void;
}

/**
 * Drift-free rest timer backed by a `Date.now()` end timestamp.
 * Recomputes remaining seconds cleanly across background/foreground transitions.
 */
export function useRestTimer(defaultSeconds = 150, externalEndAtMs?: number | null): RestTimerState {
  const [internalEndAt, setInternalEndAt] = React.useState<number | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const [total, setTotal] = React.useState(defaultSeconds);

  const endAt = externalEndAtMs !== undefined ? externalEndAtMs : internalEndAt;

  React.useEffect(() => {
    if (endAt === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endAt]);

  const remaining = endAt === null ? 0 : Math.max(0, Math.ceil((endAt - now) / 1000));

  React.useEffect(() => {
    if (externalEndAtMs === undefined && internalEndAt !== null && remaining === 0) {
      setInternalEndAt(null);
    }
  }, [externalEndAtMs, internalEndAt, remaining]);

  const start = React.useCallback(
    (seconds: number = defaultSeconds) => {
      const clamped = Math.max(1, Math.round(seconds));
      setTotal(clamped);
      const t = Date.now();
      setNow(t);
      setInternalEndAt(t + clamped * 1000);
    },
    [defaultSeconds]
  );

  const add = React.useCallback((seconds: number) => {
    setTotal((t) => Math.max(1, t + seconds));
    setInternalEndAt((e) => (e === null ? e : Math.max(Date.now(), e + seconds * 1000)));
  }, []);

  const cancel = React.useCallback(() => {
    setInternalEndAt(null);
  }, []);

  return {
    running: endAt !== null && remaining > 0,
    remaining,
    total,
    progress: endAt === null || total <= 0 ? 0 : Math.min(1, remaining / total),
    start,
    add,
    cancel,
  };
}

/**
 * Shared wall-clock ticker for elapsed session timers (drift-free across backgrounding).
 */
export function useClockNow(active: boolean, intervalMs = 1000): number {
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  React.useEffect(() => {
    if (!active) return undefined;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);

  return nowMs;
}

export const formatClock = (seconds: number): string => formatElapsedClock(seconds);
