import React from 'react';

/**
 * Rest timer that cannot drift: it stores an end timestamp and derives the remaining time.
 * Survives backgrounding because remaining time is recomputed from Date.now().
 */
export function useRestTimer(defaultSeconds = 150) {
  const [endAt, setEndAt] = React.useState<number | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const [total, setTotal] = React.useState(defaultSeconds);

  React.useEffect(() => {
    if (endAt === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endAt]);

  const remaining = endAt === null ? 0 : Math.max(0, Math.ceil((endAt - now) / 1000));

  React.useEffect(() => {
    if (endAt !== null && remaining === 0) setEndAt(null); // finished
  }, [endAt, remaining]);

  return {
    running: endAt !== null,
    remaining,
    total,
    /** 0..1 for a progress ring */
    progress: endAt === null ? 0 : remaining / total,
    start: (seconds: number = defaultSeconds) => {
      setTotal(seconds);
      setNow(Date.now());
      setEndAt(Date.now() + seconds * 1000);
    },
    add: (seconds: number) => {
      setTotal((t) => t + seconds);
      setEndAt((e) => (e === null ? e : e + seconds * 1000));
    },
    cancel: () => setEndAt(null),
  };
}

export const formatClock = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
};
