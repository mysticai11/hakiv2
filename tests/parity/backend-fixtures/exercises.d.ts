export interface LegacyExercise {
  id: string;
  legacyIds?: string[];
  name: string;
  primaryMuscle: string;
}
export const EXERCISE_CATALOG: readonly LegacyExercise[];
