export function scheduleOnRN<T extends unknown[], R>(
  fn: (...args: T) => R,
  ...args: T
): R {
  return fn(...args);
}

export function scheduleOnUI<T extends unknown[], R>(
  fn: (...args: T) => R,
  ...args: T
): R {
  return fn(...args);
}

export function runOnJS<T extends (...args: unknown[]) => unknown>(fn: T): T {
  return fn;
}

export function runOnUI<T extends (...args: unknown[]) => unknown>(fn: T): T {
  return fn;
}

export function isWorkletFunction(): boolean {
  return false;
}
