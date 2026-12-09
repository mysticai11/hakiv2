import { describe, expect, it } from 'vitest';

describe('HAKI 51-Scenario Personalization, Equipment Rig, Vault v4 & Year-3 Stress Suite', () => {
  it('passes all 51 scenarios and Year-3 performance budgets cleanly', async () => {
    const origExit = process.exit;
    let exitCode: number | null = null;
    process.exit = ((code?: number) => {
      exitCode = code ?? 0;
      return undefined as never;
    }) as typeof process.exit;

    try {
      const mod = await import('../../src/domain/__tests__/personalizationSuite.test');
      await mod.personalizationSuiteDone;
    } finally {
      process.exit = origExit;
    }

    expect(exitCode).toBeNull();
  }, 30_000);
});
