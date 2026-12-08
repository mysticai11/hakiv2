import React from 'react';

/**
 * Press-and-hold repeat for steppers.
 * First repeat after 400 ms, then every 120 ms, accelerating to 60 ms after ~1.2 s.
 * Call start() on press-in and stop() on press-out/cancel. Returns stable functions.
 */
export function useHoldRepeat(step: () => void, canStep: () => boolean = () => true) {
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const ticks = React.useRef(0);
  const stepRef = React.useRef(step);
  const canRef = React.useRef(canStep);
  stepRef.current = step;
  canRef.current = canStep;

  const stop = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const start = React.useCallback(() => {
    stop();
    ticks.current = 0;
    stepRef.current();
    const run = () => {
      if (!canRef.current()) {
        stop(); // reached a limit: stop instead of buzzing
        return;
      }
      ticks.current += 1;
      stepRef.current();
      timer.current = setTimeout(run, ticks.current > 6 ? 60 : 120);
    };
    timer.current = setTimeout(run, 400);
  }, [stop]);

  React.useEffect(() => stop, [stop]);
  return { start, stop };
}
