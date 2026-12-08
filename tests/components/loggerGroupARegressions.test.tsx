import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  EffortlessLoggerStage,
  ToastProvider,
  type LoggerExerciseDraft,
} from '../../src/kit';
import { ThemeProvider } from '../../src/theme';

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

function makeDraftExercises(): LoggerExerciseDraft[] {
  return [
    {
      id: 'ex-1',
      exerciseId: 'leg_press',
      name: 'Leg Press',
      muscleGroup: 'quads',
      lastWeightKg: 120,
      lastReps: 10,
      targetWeightKg: 122.5,
      targetReps: 10,
      defaultRestSec: 90,
      sets: [
        { id: 's-1', weightKg: 120, reps: 10, rir: 2, setType: 'working', isCompleted: false },
        { id: 's-2', weightKg: 120, reps: 10, rir: 2, setType: 'working', isCompleted: false },
      ],
    },
    {
      id: 'ex-2',
      exerciseId: 'lat_pulldown',
      name: 'Lat Pulldown',
      muscleGroup: 'lats',
      lastWeightKg: 60,
      lastReps: 10,
      targetWeightKg: 62.5,
      targetReps: 10,
      defaultRestSec: 90,
      sets: [
        { id: 's-3', weightKg: 60, reps: 10, rir: 2, setType: 'working', isCompleted: false },
      ],
    },
  ];
}

function LoggerHarness({
  initialRestSec = 0,
  onLogSpy,
  onUndoSpy,
  onAddRestSpy,
  onSkipRestSpy,
  onSwapSpy,
}: {
  readonly initialRestSec?: number;
  readonly onLogSpy?: jest.Mock;
  readonly onUndoSpy?: jest.Mock;
  readonly onAddRestSpy?: jest.Mock;
  readonly onSkipRestSpy?: jest.Mock;
  readonly onSwapSpy?: jest.Mock;
}) {
  const [exercises, setExercises] = useState<LoggerExerciseDraft[]>(makeDraftExercises);
  const [activeExIdx, setActiveExIdx] = useState(0);
  const [activeSetIdx, setActiveSetIdx] = useState(0);
  const [restSec, setRestSec] = useState(initialRestSec);

  return (
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <ThemeProvider mode="dark">
        <ToastProvider>
          <EffortlessLoggerStage
            sessionTitle="Full Body A"
            unit="kg"
            weightStepKg={2.5}
            exercises={exercises}
            activeExerciseIndex={activeExIdx}
            activeSetIndex={activeSetIdx}
            restRemainingSec={restSec}
            restTotalSec={90}
            canUndoLastLog
            onSelectSet={(eIdx, sIdx) => {
              setActiveExIdx(eIdx);
              setActiveSetIdx(sIdx);
            }}
            onSelectExercise={(eIdx) => {
              setActiveExIdx(eIdx);
              setActiveSetIdx(0);
            }}
            onSwapExercise={(eIdx) => {
              onSwapSpy?.(eIdx);
            }}
            onAddSet={() => {}}
            onChangeWeightKg={() => {}}
            onChangeReps={() => {}}
            onChangeRir={() => {}}
            onLogActiveSet={(overrides) => {
              onLogSpy?.(activeExIdx, activeSetIdx, overrides);
              setExercises((prev) =>
                prev.map((ex, eIdx) => {
                  if (eIdx !== activeExIdx) return ex;
                  return {
                    ...ex,
                    sets: ex.sets.map((s, sIdx) =>
                      sIdx === activeSetIdx ? { ...s, isCompleted: true } : s
                    ),
                  };
                })
              );
              const cur = exercises[activeExIdx];
              if (cur && activeSetIdx + 1 < cur.sets.length) {
                setActiveSetIdx(activeSetIdx + 1);
              }
            }}
            onUndoLastLog={(boundSetId) => {
              onUndoSpy?.(boundSetId);
            }}
            onAddRestSeconds={(delta) => {
              onAddRestSpy?.(delta);
              setRestSec((r) => r + delta);
            }}
            onSkipRest={() => {
              onSkipRestSpy?.();
              setRestSec(0);
            }}
          />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Group A Logger Regressions & Bottom Magnetic Queue Deck', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('A2 + T2: stays on exercise on final set, shows inline Next exercise CTA, em-dash Undo toast, and guards rapid double-tap', async () => {
    const onLogSpy = jest.fn();
    const onUndoSpy = jest.fn();
    await render(<LoggerHarness onLogSpy={onLogSpy} onUndoSpy={onUndoSpy} />);

    // Initial state: Set 1 of Leg Press
    expect(screen.getByText('Exercise 1 of 2')).toBeTruthy();
    expect(screen.getByText('Log Set 1')).toBeTruthy();

    // Tap Log Set 1 twice rapidly -> T2 600ms idempotent lock fires only once
    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    expect(onLogSpy).toHaveBeenCalledTimes(1);

    // Toast uses em-dash (zero middots) and names the logged exercise
    expect(screen.getByText('Leg Press — Set 1 logged')).toBeTruthy();
    expect(screen.queryByText(/·/)).toBeNull();

    // Advance past 600ms lock and log final set (Set 2)
    await act(async () => {
      jest.advanceTimersByTime(650);
    });
    expect(screen.getByText('Log Set 2')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('log-active-set-btn'));

    // A2: Still on Exercise 1 (Leg Press) — did NOT auto-jump to Lat Pulldown
    expect(screen.getByText('Exercise 1 of 2')).toBeTruthy();
    expect(screen.getByText('Leg Press — Set 2 logged')).toBeTruthy();
    expect(screen.getByTestId('logger-next-exercise-btn')).toBeTruthy();

    // Undo toast invokes callback bound specifically to s-2
    await fireEvent.press(screen.getByTestId('global-toast-action-btn'));
    expect(onUndoSpy).toHaveBeenCalledWith('s-2');

    // Explicit tap on inline Next exercise CTA advances to Lat Pulldown
    await fireEvent.press(screen.getByTestId('logger-next-exercise-btn'));
    expect(screen.getByText('Exercise 2 of 2')).toBeTruthy();
    expect(screen.getByText('Lat Pulldown')).toBeTruthy();
  });

  it('A2: dismisses exercise-bound Undo toast immediately when switching exercises via Bottom Magnetic Queue Deck', async () => {
    const onSwapSpy = jest.fn();
    await render(<LoggerHarness onSwapSpy={onSwapSpy} />);

    // Log Set 1 so the em-dash toast appears for Leg Press
    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    expect(screen.getByText('Leg Press — Set 1 logged')).toBeTruthy();

    // Switch directly via bottom queue ticker chip to Lat Pulldown (index 1)
    await fireEvent.press(screen.getByTestId('logger-queue-chip-1'));

    expect(screen.getByText('Exercise 2 of 2')).toBeTruthy();
    // Stale Leg Press Undo toast must be dismissed on exercise switch
    expect(screen.queryByText('Leg Press — Set 1 logged')).toBeNull();

    // Expand full Bottom Magnetic Queue Deck and trigger 1-tap Swap on exercise 0
    await fireEvent.press(screen.getByTestId('logger-queue-expand-btn'));
    expect(screen.getByTestId('logger-queue-deck-drawer')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('logger-queue-swap-0'));
    expect(onSwapSpy).toHaveBeenCalledWith(0);
  });

  it('A5: active rest pill renders interactive +30s and dismiss controls with clean bounds', async () => {
    const onAddRestSpy = jest.fn();
    const onSkipRestSpy = jest.fn();
    await render(
      <LoggerHarness
        initialRestSec={60}
        onAddRestSpy={onAddRestSpy}
        onSkipRestSpy={onSkipRestSpy}
      />
    );

    expect(screen.getByTestId('rest-timer-lane')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rest-add-30-btn'));
    expect(onAddRestSpy).toHaveBeenCalledWith(30);

    await fireEvent.press(screen.getByTestId('rest-skip-btn'));
    expect(onSkipRestSpy).toHaveBeenCalledTimes(1);
  });
});
