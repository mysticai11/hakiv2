import { describe, expect, it, vi } from 'vitest';
import {
  resolveAndroidBackPress,
  type BackArbiterHandlers,
} from '../../src/navigation/backArbiter';

describe('Android 4-Level Back Arbiter', () => {
  function makeHandlers(
    overrides: Partial<{
      sheet: boolean;
      stack: boolean;
      notToday: boolean;
    }> = {}
  ) {
    const calls: string[] = [];
    const handlers: BackArbiterHandlers = {
      isSheetOpen: () => Boolean(overrides.sheet),
      closeTopSheet: vi.fn(() => calls.push('sheet')),
      canPopStack: () => Boolean(overrides.stack),
      popStack: vi.fn(() => calls.push('stack')),
      isNotOnTodayTab: () => Boolean(overrides.notToday),
      navigateToTodayTab: vi.fn(() => calls.push('tab')),
    };
    return { handlers, calls };
  }

  it('strictly follows sheet -> stack -> tab -> exit priority order', () => {
    // 1. Open sheet wins over stack & tab
    const c1 = makeHandlers({ sheet: true, stack: true, notToday: true });
    expect(resolveAndroidBackPress(c1.handlers)).toEqual({ handled: true, level: 'sheet' });
    expect(c1.calls).toEqual(['sheet']);

    // 2. Stack wins over non-Today tab
    const c2 = makeHandlers({ sheet: false, stack: true, notToday: true });
    expect(resolveAndroidBackPress(c2.handlers)).toEqual({ handled: true, level: 'stack' });
    expect(c2.calls).toEqual(['stack']);

    // 3. Non-Today tab switches back to Today
    const c3 = makeHandlers({ sheet: false, stack: false, notToday: true });
    expect(resolveAndroidBackPress(c3.handlers)).toEqual({ handled: true, level: 'tab' });
    expect(c3.calls).toEqual(['tab']);

    // 4. Root Today tab yields false so Android OS exits cleanly
    const c4 = makeHandlers({ sheet: false, stack: false, notToday: false });
    expect(resolveAndroidBackPress(c4.handlers)).toEqual({ handled: false, level: 'exit' });
    expect(c4.calls).toEqual([]);
  });
});
