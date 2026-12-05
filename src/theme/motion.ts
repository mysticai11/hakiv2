/**
 * HAKIV2 Locked Motion Curves & Springs (2026 Native Research Alignment)
 *
 * - Exact cubic bezier curves for non-gesture state transitions (Reanimated 4.8 CSS Transitions API / withTiming).
 * - Exact duration-based springs (`SPRING_SETTLE`, `SPRING_SNAP`, `SPRING_SHEET`) with `overshootClamping: true` at hard edges.
 * - Opacity/color effects strictly use `dampingRatio: 1` (zero overshoot).
 * - Never scatter raw ms durations outside `src/theme/`.
 */

export interface BezierCurve {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface MotionSpringConfig {
  readonly duration: number;
  readonly dampingRatio: number;
  readonly overshootClamping?: boolean;
}

export const EASE_OUT: BezierCurve = { x1: 0.23, y1: 1, x2: 0.32, y2: 1 };
export const EASE_IN_OUT: BezierCurve = { x1: 0.77, y1: 0, x2: 0.175, y2: 1 };
export const EASE_SHEET: BezierCurve = { x1: 0.32, y1: 0.72, x2: 0, y2: 1 };

export const SPRING_SETTLE: MotionSpringConfig = {
  duration: 400,
  dampingRatio: 1,
  overshootClamping: true,
};

export const SPRING_SNAP: MotionSpringConfig = {
  duration: 400,
  dampingRatio: 0.8,
};

export const SPRING_SHEET: MotionSpringConfig = {
  duration: 300,
  dampingRatio: 0.8,
  overshootClamping: true,
};

export const SPRING_EFFECTS: MotionSpringConfig = {
  duration: 240,
  dampingRatio: 1,
  overshootClamping: true,
};

export const MOTION_DURATION_MS = {
  instant: 0,
  press: 120,
  fast: 160,
  collapse: 220,
  standard: 240,
  sheet: 300,
  settle: 400,
  slow: 420,
} as const;

export const MOTION_SCALE = {
  press: 0.97,
  entry: 0.94,
} as const;
