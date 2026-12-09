import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('Native Haptics & Offline Audio Cue Engine', () => {
  beforeEach(async () => {
    vi.resetModules();
    const audioShim = await import('../shims/expoAudio');
    audioShim.resetAudioShimStats();
  });

  afterEach(async () => {
    const audioMod = await import('../../src/native/audio');
    audioMod.resetAudioCuePlayerForTest();
    audioMod.setSoundEnabled(false);
    const hapticsMod = await import('../../src/native/haptics');
    hapticsMod.setHapticsEnabled(true);
  });

  it('respects setHapticsEnabled toggle and never throws in Node/test runtime', async () => {
    const { haptics, isHapticsEnabled, setHapticsEnabled } = await import('../../src/native/haptics');
    expect(isHapticsEnabled()).toBe(true);

    setHapticsEnabled(false);
    expect(isHapticsEnabled()).toBe(false);
    expect(() => {
      haptics.keyTap();
      haptics.clockTick();
      haptics.logSet();
      haptics.restComplete();
      haptics.prPulse();
      haptics.workoutSaved();
      haptics.destructiveConfirm();
    }).not.toThrow();

    setHapticsEnabled(true);
    expect(isHapticsEnabled()).toBe(true);
    expect(() => {
      haptics.keyTap();
      haptics.clockTick();
      haptics.confirm();
    }).not.toThrow();
  });

  it('does not play rest chime when sound is disabled and plays rest_chime.wav when enabled', async () => {
    const { playRestCompleteCue, setSoundEnabled, isSoundEnabled } = await import('../../src/native/audio');
    const audioShim = await import('../shims/expoAudio');

    expect(isSoundEnabled()).toBe(true);
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    await playRestCompleteCue();
    expect(audioShim.getAudioShimStats().playCallCount).toBe(0);

    setSoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
    await playRestCompleteCue();
    expect(audioShim.getAudioShimStats().hasPlayer).toBe(true);
    expect(audioShim.getAudioShimStats().playCallCount).toBe(1);
  });
});
