import React from 'react';

export interface UseHoldRepeatOptions {
  readonly canStep?: () => boolean;
  readonly onBoundaryHit?: () => void;
}

/**
 * Press-and-hold repeat for steppers (`T10`):
 * First repeat after 400 ms, then every 120 ms, accelerating to 60 ms after ~1.2 s.
 * Halts cleanly at `min`/`max` when `canStep()` returns false and fires `onBoundaryHit` once.
 */
export function useHoldRepeat(
  step: () => void,
  canStepOrOptions: (() => boolean) | UseHoldRepeatOptions = () => true
): { readonly start: () => void; readonly stop: () => void } {
  const canStep =
    typeof canStepOrOptions === 'function'
      ? canStepOrOptions
      : (canStepOrOptions.canStep ?? (() => true));
  const onBoundaryHit =
    typeof canStepOrOptions === 'function' ? undefined : canStepOrOptions.onBoundaryHit;

  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const ticks = React.useRef(0);
  const stepRef = React.useRef(step);
  const canRef = React.useRef(canStep);
  const boundaryRef = React.useRef(onBoundaryHit);
  stepRef.current = step;
  canRef.current = canStep;
  boundaryRef.current = onBoundaryHit;

  const stop = React.useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const start = React.useCallback(() => {
    stop();
    ticks.current = 0;
    if (!canRef.current()) {
      boundaryRef.current?.();
      return;
    }
    stepRef.current();
    const run = () => {
      if (!canRef.current()) {
        boundaryRef.current?.();
        stop();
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
