import { describe, expect, it, vi } from 'vitest';
import {
  resolveAndroidBackPress,
  type BackArbiterHandlers,
} from '../../src/navigation/backArbiter';
import {
  applyKeypadBackspace,
  applyKeypadDigit,
  applyKeypadStep,
  createKeypadDraft,
  switchKeypadField,
  validateKeypadForLog,
} from '../../src/ui/keypad/keypadLogic';

describe('CustomKeypad pure state machine', () => {
  it('focuses empty weighted set as blank string (renders em-dash), never literal "0"', () => {
    const draft = createKeypadDraft({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'weight',
      weightKg: null,
      reps: 10,
      isBodyweight: false,
      unit: 'kg',
      rir: null,
    });
    expect(draft.weightText).toBe('');
    expect(draft.repsText).toBe('10');
    expect(draft.freshWeight).toBe(true);
  });

  it('overwrites prefilled load cleanly on first keypress and preserves up to 2 decimal places', () => {
    let draft = createKeypadDraft({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'weight',
      weightKg: 50,
      reps: 8,
      isBodyweight: false,
      unit: 'kg',
      rir: 1,
    });
    expect(draft.weightText).toBe('50');

    // First digit overwrites 50 -> "1"
    draft = applyKeypadDigit(draft, '1');
    draft = applyKeypadDigit(draft, '1');
    draft = applyKeypadDigit(draft, '.');
    draft = applyKeypadDigit(draft, '2');
    draft = applyKeypadDigit(draft, '5');
    // Third decimal digit is ignored
    draft = applyKeypadDigit(draft, '9');

    expect(draft.weightText).toBe('11.25');

    const result = validateKeypadForLog(draft, 'kg');
    expect(result.ok).toBe(true);
    expect(result.weightKg).toBe(11.25);
    expect(result.reps).toBe(8);
  });

  it('applies exact ±step (1.25 / 2.5 / 5) without rounding to 1 decimal place', () => {
    let draft = createKeypadDraft({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'weight',
      weightKg: 10,
      reps: 10,
      isBodyweight: false,
      unit: 'kg',
      rir: null,
    });

    draft = applyKeypadStep(draft, 1, 1.25);
    expect(draft.weightText).toBe('11.25');

    draft = applyKeypadStep(draft, 1, 1.25);
    expect(draft.weightText).toBe('12.5');

    draft = applyKeypadStep(draft, -1, 1.25);
    expect(draft.weightText).toBe('11.25');
  });

  it('blocks 0 kg weighted set with top validation banner without populating literal 0', () => {
    const draft = createKeypadDraft({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'weight',
      weightKg: null,
      reps: 10,
      isBodyweight: false,
      unit: 'kg',
      rir: null,
    });

    const validation = validateKeypadForLog(draft, 'kg');
    expect(validation.ok).toBe(false);
    expect(validation.nextState.weightText).toBe('');
    expect(validation.nextState.validationBanner).toContain('Enter a load above 0');
  });

  it('allows bodyweight sets with 0 external load and supports backspace + field switch', () => {
    let draft = createKeypadDraft({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'reps',
      weightKg: null,
      reps: 12,
      isBodyweight: true,
      unit: 'kg',
      rir: null,
    });
    draft = applyKeypadBackspace(draft, false);
    expect(draft.repsText).toBe('1');
    draft = applyKeypadDigit(draft, '5');
    expect(draft.repsText).toBe('15');

    const switched = switchKeypadField(draft, 'weight');
    expect(switched.field).toBe('weight');
    expect(switched.freshWeight).toBe(true);

    const validation = validateKeypadForLog(switched, 'kg');
    expect(validation.ok).toBe(true);
    expect(validation.weightKg).toBe(0);
    expect(validation.reps).toBe(15);
  });
});

describe('Android 5-Level Back Arbiter', () => {
  function makeHandlers(overrides: Partial<{
    keypad: boolean;
    sheet: boolean;
    stack: boolean;
    notToday: boolean;
  }> = {}) {
    const calls: string[] = [];
    const handlers: BackArbiterHandlers = {
      isKeypadOpen: () => Boolean(overrides.keypad),
      closeKeypad: vi.fn(() => calls.push('keypad')),
      isSheetOpen: () => Boolean(overrides.sheet),
      closeTopSheet: vi.fn(() => calls.push('sheet')),
      canPopStack: () => Boolean(overrides.stack),
      popStack: vi.fn(() => calls.push('stack')),
      isNotOnTodayTab: () => Boolean(overrides.notToday),
      navigateToTodayTab: vi.fn(() => calls.push('tab')),
    };
    return { handlers, calls };
  }

  it('strictly follows keypad -> sheet -> stack -> tab -> exit priority order', () => {
    // 1. Keypad wins over everything
    const c1 = makeHandlers({ keypad: true, sheet: true, stack: true, notToday: true });
    expect(resolveAndroidBackPress(c1.handlers)).toEqual({ handled: true, level: 'keypad' });
    expect(c1.calls).toEqual(['keypad']);

    // 2. Sheet wins over stack & tab
    const c2 = makeHandlers({ keypad: false, sheet: true, stack: true, notToday: true });
    expect(resolveAndroidBackPress(c2.handlers)).toEqual({ handled: true, level: 'sheet' });
    expect(c2.calls).toEqual(['sheet']);

    // 3. Stack wins over non-Today tab
    const c3 = makeHandlers({ keypad: false, sheet: false, stack: true, notToday: true });
    expect(resolveAndroidBackPress(c3.handlers)).toEqual({ handled: true, level: 'stack' });
    expect(c3.calls).toEqual(['stack']);

    // 4. Non-Today tab switches back to Today
    const c4 = makeHandlers({ keypad: false, sheet: false, stack: false, notToday: true });
    expect(resolveAndroidBackPress(c4.handlers)).toEqual({ handled: true, level: 'tab' });
    expect(c4.calls).toEqual(['tab']);

    // 5. Root Today tab yields false so Android OS exits cleanly
    const c5 = makeHandlers({ keypad: false, sheet: false, stack: false, notToday: false });
    expect(resolveAndroidBackPress(c5.handlers)).toEqual({ handled: false, level: 'exit' });
    expect(c5.calls).toEqual([]);
  });
});
