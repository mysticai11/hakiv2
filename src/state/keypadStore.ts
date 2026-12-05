import { create } from 'zustand';
import type { WeightUnit } from '../domain/types';
import {
  applyKeypadBackspace,
  applyKeypadCopyPrev,
  applyKeypadDigit,
  applyKeypadStep,
  createKeypadDraft,
  switchKeypadField,
  validateKeypadForLog,
  type KeypadDraftState,
  type KeypadField,
  type KeypadValidationResult,
} from '../ui/keypad/keypadLogic';

export interface KeypadStoreState {
  readonly draft: KeypadDraftState | null;

  open: (params: {
    readonly exerciseIndex: number;
    readonly setIndex: number;
    readonly field: KeypadField;
    readonly weightKg: number | null;
    readonly reps: number;
    readonly isBodyweight: boolean;
    readonly unit: WeightUnit;
    readonly rir: number | null;
  }) => void;
  close: () => void;
  pressDigit: (key: string) => void;
  backspace: (clearAll?: boolean) => void;
  step: (direction: 1 | -1, stepInDisplayUnit: number) => void;
  copyPrev: (prevWeightKg: number | null, prevReps: number | null, unit: WeightUnit) => void;
  switchField: (field: KeypadField) => void;
  setRir: (rir: number | null) => void;
  validateAndPrepareLog: (unit: WeightUnit) => KeypadValidationResult | null;
}

export const useKeypadStore = create<KeypadStoreState>((set, get) => ({
  draft: null,

  open: (params) => {
    set({ draft: createKeypadDraft(params) });
  },

  close: () => {
    set({ draft: null });
  },

  pressDigit: (key) => {
    const cur = get().draft;
    if (!cur) return;
    set({ draft: applyKeypadDigit(cur, key) });
  },

  backspace: (clearAll = false) => {
    const cur = get().draft;
    if (!cur) return;
    set({ draft: applyKeypadBackspace(cur, clearAll) });
  },

  step: (direction, stepInDisplayUnit) => {
    const cur = get().draft;
    if (!cur) return;
    set({ draft: applyKeypadStep(cur, direction, stepInDisplayUnit) });
  },

  copyPrev: (prevWeightKg, prevReps, unit) => {
    const cur = get().draft;
    if (!cur) return;
    set({ draft: applyKeypadCopyPrev(cur, prevWeightKg, prevReps, unit) });
  },

  switchField: (field) => {
    const cur = get().draft;
    if (!cur) return;
    set({ draft: switchKeypadField(cur, field) });
  },

  setRir: (rir) => {
    const cur = get().draft;
    if (!cur) return;
    set({ draft: { ...cur, rir } });
  },

  validateAndPrepareLog: (unit) => {
    const cur = get().draft;
    if (!cur) return null;
    const result = validateKeypadForLog(cur, unit);
    set({ draft: result.nextState });
    return result;
  },
}));
