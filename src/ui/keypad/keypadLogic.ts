/**
 * Pure CustomKeypad State Machine (100% unit-testable in Vitest).
 *
 * Enforces Stage 3 Precision & UX Rules:
 * - Empty weighted sets focus into blank `weightText = ''` (renders `—`), NEVER literal `"0"`.
 * - Overwrite-on-first-keypress (`freshWeight` / `freshReps`).
 * - Exact numeric `±step` bound to Settings (`1.25 / 2.5 / 5`), preserving up to 2 meaningful decimals
 *   without ever feeding 1-decimal rounded strings back into stored state.
 * - `0 kg` save guard returns a non-blocking validation banner message without clearing digits or
 *   populating literal `0`.
 */

import { formatLoadNumber, unitToKg } from '../../domain/formatters';
import type { WeightUnit } from '../../domain/types';

export type KeypadField = 'weight' | 'reps';

export interface KeypadDraftState {
  readonly exerciseIndex: number;
  readonly setIndex: number;
  readonly field: KeypadField;
  readonly weightText: string; // '' renders as '—'
  readonly repsText: string;
  readonly freshWeight: boolean;
  readonly freshReps: boolean;
  readonly isBodyweight: boolean;
  readonly rir: number | null;
  readonly validationBanner: string | null;
}

export function createKeypadDraft(params: {
  readonly exerciseIndex: number;
  readonly setIndex: number;
  readonly field: KeypadField;
  readonly weightKg: number | null;
  readonly reps: number;
  readonly isBodyweight: boolean;
  readonly unit: WeightUnit;
  readonly rir: number | null;
}): KeypadDraftState {
  const hasWeight = params.weightKg !== null && params.weightKg > 0;
  return {
    exerciseIndex: params.exerciseIndex,
    setIndex: params.setIndex,
    field: params.field,
    // NEVER populate literal "0" on blank weighted set!
    weightText: hasWeight ? formatLoadNumber(params.weightKg, params.unit) : '',
    repsText: params.reps > 0 ? String(params.reps) : '',
    freshWeight: true,
    freshReps: true,
    isBodyweight: params.isBodyweight,
    rir: params.rir,
    validationBanner: null,
  };
}

export function applyKeypadDigit(state: KeypadDraftState, key: string): KeypadDraftState {
  const isWeight = state.field === 'weight';
  const current = isWeight ? state.weightText : state.repsText;
  const isFresh = isWeight ? state.freshWeight : state.freshReps;

  let next: string;

  if (key === '.') {
    if (!isWeight) return state;
    if (isFresh) {
      next = '0.';
    } else if (!current.includes('.')) {
      next = current.length > 0 ? `${current}.` : '0.';
    } else {
      return state;
    }
  } else if (/^[0-9]$/.test(key)) {
    if (isFresh) {
      next = key;
    } else if (current === '0') {
      next = key;
    } else {
      // Allow up to 2 decimal places for weight, max 6 chars overall
      const dotIdx = current.indexOf('.');
      if (dotIdx !== -1 && current.length - dotIdx - 1 >= 2) {
        return state;
      }
      if (current.length >= 6) return state;
      next = `${current}${key}`;
    }
  } else {
    return state;
  }

  return isWeight
    ? { ...state, weightText: next, freshWeight: false, validationBanner: null }
    : { ...state, repsText: next, freshReps: false, validationBanner: null };
}

export function applyKeypadBackspace(state: KeypadDraftState, clearAll = false): KeypadDraftState {
  const isWeight = state.field === 'weight';
  if (clearAll) {
    return isWeight
      ? { ...state, weightText: '', freshWeight: true, validationBanner: null }
      : { ...state, repsText: '', freshReps: true, validationBanner: null };
  }
  return isWeight
    ? {
        ...state,
        weightText: state.weightText.slice(0, -1),
        freshWeight: false,
        validationBanner: null,
      }
    : {
        ...state,
        repsText: state.repsText.slice(0, -1),
        freshReps: false,
        validationBanner: null,
      };
}

export function applyKeypadStep(
  state: KeypadDraftState,
  direction: 1 | -1,
  stepInDisplayUnit: number
): KeypadDraftState {
  if (state.field === 'reps') {
    const curReps = parseInt(state.repsText, 10) || 0;
    const nextReps = Math.max(0, curReps + direction);
    return {
      ...state,
      repsText: nextReps > 0 ? String(nextReps) : '',
      freshReps: true,
      validationBanner: null,
    };
  }

  const parsed = parseFloat(state.weightText);
  const curDisplay = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  const rawNext = Math.max(0, curDisplay + direction * stepInDisplayUnit);
  const exact2dp = Math.round(rawNext * 100) / 100;
  const nextText = exact2dp > 0 ? formatLoadNumber(exact2dp, 'kg') : '';

  return {
    ...state,
    weightText: nextText,
    freshWeight: true,
    validationBanner: null,
  };
}

export function switchKeypadField(state: KeypadDraftState, field: KeypadField): KeypadDraftState {
  return {
    ...state,
    field,
    freshWeight: field === 'weight' ? true : state.freshWeight,
    freshReps: field === 'reps' ? true : state.freshReps,
    validationBanner: null,
  };
}

export function applyKeypadCopyPrev(
  state: KeypadDraftState,
  prevWeightKg: number | null,
  prevReps: number | null,
  unit: WeightUnit
): KeypadDraftState {
  const hasPrevWeight = prevWeightKg !== null && prevWeightKg > 0;
  const hasPrevReps = prevReps !== null && prevReps > 0;
  return {
    ...state,
    weightText: hasPrevWeight ? formatLoadNumber(prevWeightKg, unit) : state.weightText,
    repsText: hasPrevReps ? String(prevReps) : state.repsText,
    freshWeight: true,
    freshReps: true,
    validationBanner: null,
  };
}

export function parseKeypadCommitValues(
  state: KeypadDraftState,
  unit: WeightUnit
): { readonly weightKg: number | null; readonly reps: number } {
  const parsedW = parseFloat(state.weightText);
  const weightKg =
    Number.isFinite(parsedW) && parsedW > 0 ? unitToKg(parsedW, unit) : state.isBodyweight ? 0 : null;
  const parsedR = parseInt(state.repsText, 10);
  const reps = Number.isFinite(parsedR) && parsedR > 0 ? parsedR : 0;
  return { weightKg, reps };
}

export interface KeypadValidationResult {
  readonly ok: boolean;
  readonly weightKg: number | null;
  readonly reps: number;
  readonly nextState: KeypadDraftState;
}

/**
 * Validates before logging a set.
 * Enforces `0 kg` save guard on weighted sets without populating literal `0`.
 */
export function validateKeypadForLog(
  state: KeypadDraftState,
  unit: WeightUnit
): KeypadValidationResult {
  const { weightKg, reps } = parseKeypadCommitValues(state, unit);

  if (!state.isBodyweight && (weightKg === null || weightKg <= 0)) {
    return {
      ok: false,
      weightKg,
      reps,
      nextState: {
        ...state,
        field: 'weight',
        validationBanner: `Enter a load above 0 (${unit.toUpperCase()}) before logging this set.`,
      },
    };
  }

  if (reps <= 0) {
    return {
      ok: false,
      weightKg,
      reps,
      nextState: {
        ...state,
        field: 'reps',
        validationBanner: 'Enter reps greater than 0 before logging this set.',
      },
    };
  }

  return {
    ok: true,
    weightKg,
    reps,
    nextState: {
      ...state,
      validationBanner: null,
    },
  };
}
