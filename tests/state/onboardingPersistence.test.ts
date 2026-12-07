import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { VaultRepository } from '../../src/data/vaultRepository';
import { programStudio } from '../../src/domain';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';

describe('Brick 0 SQLite Onboarding & Preference Persistence', () => {
  let repo: VaultRepository;

  beforeEach(async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();
  });

  afterEach(() => {
    usePreferencesStore.getState().setTheme('dark');
    usePreferencesStore.getState().setUnit('kg');
    usePreferencesStore.getState().setOnboardingCompleted(false);
  });

  it('persists theme, unit, chosen program, and onboarding completion across full re-hydration', async () => {
    const store = useActiveSessionStore.getState();

    await store.setThemeMode('light');
    await store.updateProfile({ unit: 'lb', hasCompletedSetup: true });
    const plan = programStudio.createProgramFromTemplate('upper_lower_4');
    expect(plan).not.toBeNull();
    if (plan) {
      await store.updateProgram(plan);
    }
    await store.setOnboardingCompleted(true);

    // Wipe in-memory Zustand state completely to simulate cold process relaunch
    usePreferencesStore.getState().setTheme('dark');
    usePreferencesStore.getState().setUnit('kg');
    usePreferencesStore.getState().setOnboardingCompleted(false);
    useActiveSessionStore.setState({ profile: null });

    await useActiveSessionStore.getState().hydrate();

    const restoredPrefs = usePreferencesStore.getState();
    const restoredProfile = useActiveSessionStore.getState().profile;
    expect(restoredPrefs.theme).toBe('light');
    expect(restoredPrefs.unit).toBe('lb');
    expect(restoredPrefs.onboardingCompleted).toBe(true);
    expect(restoredProfile?.hasCompletedSetup).toBe(true);
    expect(restoredProfile?.program?.id).toBe(plan?.id);
  });
});
