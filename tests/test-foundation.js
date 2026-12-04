import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../src/data/store.js';
import { restTimer } from '../src/data/restTimer.js';
import { nativeBridge } from '../src/data/native.js';
import { feedback, canTriggerHaptics, canTriggerSound } from '../src/lib/feedback.js';

test('Phase 2 Foundation: Timestamp Timers & Feedback Guardrails', async (t) => {
  await store.init();
  await store.resetAllData();

  await t.test('restTimer uses timestamp anchors without interval-count drift', () => {
    restTimer.skip();
    restTimer.start(90, 'Bench Press');
    const st1 = restTimer.getState();
    assert.equal(st1.isActive, true);
    assert.equal(st1.durationSeconds, 90);
    assert.ok(st1.remainingSeconds >= 89 && st1.remainingSeconds <= 90);

    // Simulate OS background / screen sleep advancing 40s instantaneously
    restTimer.endsAtMs -= 40_000;
    const stAfterSleep = restTimer.getState();
    assert.ok(stAfterSleep.remainingSeconds >= 49 && stAfterSleep.remainingSeconds <= 50);

    // Pause freezes remaining milliseconds accurately
    restTimer.togglePause();
    const pausedState = restTimer.getState();
    assert.equal(pausedState.isPaused, true);
    assert.ok(pausedState.remainingSeconds >= 49 && pausedState.remainingSeconds <= 50);

    // Adjust adds/subtracts seconds cleanly while paused
    restTimer.adjust(15);
    const adjusted = restTimer.getState();
    assert.ok(adjusted.remainingSeconds >= 64 && adjusted.remainingSeconds <= 65);

    restTimer.skip();
    assert.equal(restTimer.getState().isActive, false);
  });

  await t.test('workout session elapsed clock tracks timestamps across background & pause', () => {
    store.startFreestyleWorkout('2026-12-02');
    const s = store.activeSession;
    assert.ok(s && s.startedAtMs);

    // Simulate 125 seconds elapsed cleanly
    store.updateActiveSession((cur) => {
      cur.startedAtMs = Date.now() - 125_000;
      cur.totalPausedMs = 0;
      cur.isPaused = false;
    });
    const elapsed = store.getActiveElapsedSeconds();
    assert.ok(elapsed >= 124 && elapsed <= 126);

    // Pause freezes elapsed clock
    store.toggleActiveWorkoutPause();
    const pausedElapsed = store.getActiveElapsedSeconds();
    assert.ok(pausedElapsed >= 124 && pausedElapsed <= 126);

    store.discardActiveWorkout();
  });

  await t.test('feedback module safely no-ops off native and respects haptics & sound flags', async () => {
    nativeBridge.setFeedbackPrefs({ hapticsEnabled: true, soundEnabled: true });
    assert.equal(canTriggerHaptics(), false); // non-native web/node returns false cleanly
    assert.equal(canTriggerSound(), false); // non-browser node returns false cleanly
    await assert.doesNotReject(async () => {
      await feedback.tap();
      await feedback.select();
      await feedback.detent();
      await feedback.success();
      await feedback.setComplete();
      await feedback.pr();
      await feedback.undo();
      await feedback.warning();
      await feedback.destructive();
      await feedback.finish();
    });
    nativeBridge.setFeedbackPrefs({ hapticsEnabled: true, soundEnabled: false });
    assert.equal(canTriggerSound(), false);
  });
});
