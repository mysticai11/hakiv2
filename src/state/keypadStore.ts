import { create } from 'zustand';
import type { WeightUnit } from '../domain/types';
import {
  applyKeypadBackspace,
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
  switchField: (field: KeypadField) => void;
  setRir: (rir: number) => void;
  validateAndPrepareLog: (unit: WeightUnit) => KeypadValidationResult | null;
}

export const useKeypadStore = create<KeypadStoreState>((set, get) => ({
  draft: null,

  open: (params) => set({ draft: createKeypadDraft(params) }),

  close: () => set({ draft: null }),

  pressDigit: (key) =>
    set((state) => (state.draft ? { draft: applyKeypadDigit(state.draft, key) } : state)),

  backspace: (clearAll = false) =>
    set((state) => (state.draft ? { draft: applyKeypadBackspace(state.draft, clearAll) } : state)),

  step: (direction, stepInDisplayUnit) =>
    set((state) =>
      state.draft
        ? { draft: applyKeypadStep(state.draft, direction, stepInDisplayUnit) }
        : state
    ),

  switchField: (field) =>
    set((state) => (state.draft ? { draft: switchKeypadField(state.draft, field) } : state)),

  setRir: (rir) =>
    set((state) =>
      state.draft ? { draft: { ...state.draft, rir, validationBanner: null } } : state
    ),

  validateAndPrepareLog: (unit) => {
    const current = get().draft;
    if (!current) return null;
    const result = validateKeypadForLog(current, unit);
    set({ draft: result.nextState });
    return result;
  },
}));
