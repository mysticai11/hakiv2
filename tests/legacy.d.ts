declare module '*/legacy-reference/src/data/backupCrypto.js' {
  export function encryptVaultPayload(
    payload: Record<string, unknown>,
    passphrase: string
  ): Promise<Record<string, unknown>>;
  export function decryptVaultPayload(
    container: unknown,
    passphrase: string
  ): Promise<Record<string, unknown>>;
}

declare module '*/legacy-reference/src/data/exercises.js' {
  export interface LegacyExercise {
    id: string;
    legacyIds?: string[];
    name: string;
    primaryMuscle: string;
  }
  export const EXERCISE_CATALOG: readonly LegacyExercise[];
}
