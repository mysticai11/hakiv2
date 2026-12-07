import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { tapeReview } from '../../src/domain';
import { computeWorkoutVolumeKg, getWorkingSetsCount } from '../../src/domain/analytics';
import { formatDuration, formatTonnage } from '../../src/domain/formatters';
import {
  ArchivalPixelSeal,
  EarnedVfxBurst,
  EditorialSheet,
  RestPacingStrip,
  TactileButton,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface FinishWorkoutChainSheetProps {
  readonly visible: boolean;
  readonly elapsedSeconds: number;
  readonly onDismiss: () => void;
  readonly onCompletedDone: () => void;
  readonly onShareDayPoster: (workoutId: string) => void;
}

/**
 * 2-Stage Finish Workout Chain (`EditorialSheet`):
 * 1. Review & Save (working sets, volume, duration, notes, explicit 2-step Discard confirm)
 * 2. Earned Summary Celebration (Tape Review ghost diff, RestPacingStrip, ArchivalPixelSeal,
 *    Tier-2/3 <Atlas> Sakuga, and 1-tap Share Day Poster CTA)
 */
export function FinishWorkoutChainSheet({
  visible,
  elapsedSeconds,
  onDismiss,
  onCompletedDone,
  onShareDayPoster,
}: FinishWorkoutChainSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const finishWorkout = useActiveSessionStore((s) => s.finishWorkout);
  const discardWorkout = useActiveSessionStore((s) => s.discardWorkout);
  const clearCompletedSummary = useActiveSessionStore((s) => s.clearCompletedSummary);
  const lastCompletedSummary = useActiveSessionStore((s) => s.lastCompletedSummary);

  const [sessionNotes, setSessionNotes] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [vfxCount, setVfxCount] = useState(0);

  const draftStats = useMemo(() => {
    if (!activeSession) return { sets: 0, volumeKg: 0 };
    const workingSets = activeSession.exercises.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => s.isCompleted && s.setType !== 'warmup').length,
      0
    );
    const volumeKg = activeSession.exercises.reduce(
      (sum, ex) =>
        sum +
        ex.sets
          .filter((s) => s.isCompleted && s.setType !== 'warmup')
          .reduce((acc, s) => acc + (s.weightKg ?? 0) * s.reps, 0),
      0
    );
    return { sets: workingSets, volumeKg };
  }, [activeSession]);

  const savedReview = useMemo(() => {
    if (!lastCompletedSummary || !profile) return null;
    return tapeReview.buildTapeReview({
      current: lastCompletedSummary.workout,
      history: profile.workouts,
      unit,
      ctx: {
        weights: profile.weights,
        customExercises: profile.customExercises,
      },
    });
  }, [lastCompletedSummary, profile, unit]);

  const handleSaveWorkout = async () => {
    if (saving || !activeSession) return;
    setSaving(true);
    try {
      const summary = await finishWorkout({
        notes: sessionNotes.trim() || undefined,
        nowMs: Date.now(),
      });
      if (summary && summary.prCount > 0) {
        haptics.prPulse();
      } else {
        haptics.workoutSaved();
      }
      setVfxCount((c) => c + 1);
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = async () => {
    if (!confirmDiscard) {
      haptics.lightTick();
      setConfirmDiscard(true);
      return;
    }
    haptics.destructiveConfirm();
    await discardWorkout();
    setConfirmDiscard(false);
    onDismiss();
    onCompletedDone();
  };

  const showCelebration = lastCompletedSummary !== null;

  return (
    <EditorialSheet
      sheetId="finish-workout-chain-sheet"
      visible={visible}
      onDismiss={() => {
        setConfirmDiscard(false);
        if (showCelebration) {
          clearCompletedSummary();
          onCompletedDone();
        } else {
          onDismiss();
        }
      }}
      detents={['auto', 0.86]}
      testID="finish-workout-chain-sheet"
    >
      {showCelebration && lastCompletedSummary ? (
        <View style={{ gap: spacing.md }}>
          <View style={styles.celebrateHead}>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: palette.sage,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                SESSION RECORDED
              </Text>
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.displayMedium,
                  fontSize: typeScale.sheetTitle.fontSize,
                  lineHeight: typeScale.sheetTitle.lineHeight,
                }}
              >
                {lastCompletedSummary.workout.name}
              </Text>
            </View>
            <EarnedVfxBurst
              testID="finish-celebration-vfx"
              tier={lastCompletedSummary.prCount > 0 ? 2 : 3}
              triggerCount={vfxCount}
              size={56}
            />
          </View>

          <View
            style={[
              styles.summaryCard,
              elevation.surface,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <View style={styles.statsGrid}>
              <View>
                <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                  VOLUME
                </Text>
                <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.rowTitle.fontSize }]}>
                  {formatTonnage(computeWorkoutVolumeKg(lastCompletedSummary.workout), unit).compact}
                </Text>
              </View>
              <View>
                <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                  WORKING SETS
                </Text>
                <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.rowTitle.fontSize }]}>
                  {getWorkingSetsCount(lastCompletedSummary.workout)}
                </Text>
              </View>
              <View>
                <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                  PRs DETECTED
                </Text>
                <Text
                  style={[
                    styles.tabnum,
                    {
                      color: lastCompletedSummary.prCount > 0 ? palette.sage : palette.inkPrimary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.rowTitle.fontSize,
                    },
                  ]}
                >
                  {lastCompletedSummary.prCount}
                </Text>
              </View>
            </View>

            <ArchivalPixelSeal
              seal={lastCompletedSummary.prCount > 0 ? 'pr' : 'club'}
              label={
                lastCompletedSummary.prCount > 0
                  ? `${lastCompletedSummary.prCount} Personal Record${lastCompletedSummary.prCount > 1 ? 's' : ''} stamped`
                  : 'Workout archived to vault'
              }
            />

            {savedReview ? (
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                {savedReview.headline}
              </Text>
            ) : null}
          </View>

          {savedReview && savedReview.pacing.restIntervalsSeconds.length > 0 ? (
            <RestPacingStrip
              title="Rest intervals between sets"
              intervals={savedReview.pacing.restIntervalsSeconds.slice(0, 6).map((sec, i) => ({
                label: `Rest ${i + 1}`,
                restSeconds: Math.round(sec),
                isExtended: sec > 150,
              }))}
            />
          ) : null}

          <View style={[styles.twoUp, { gap: spacing.sm }]}>
            <TactileButton
              testID="finish-share-poster-btn"
              label="Share Day Poster"
              variant="primary"
              style={styles.flexCol}
              onPress={() => {
                const wid = lastCompletedSummary.workout.id;
                clearCompletedSummary();
                onShareDayPoster(wid);
              }}
            />
            <TactileButton
              testID="finish-done-btn"
              label="Done"
              variant="secondary"
              onPress={() => {
                clearCompletedSummary();
                onCompletedDone();
              }}
            />
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          <View>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.sheetTitle.fontSize,
                lineHeight: typeScale.sheetTitle.lineHeight,
              }}
            >
              Finish workout?
            </Text>
            <Text
              style={{
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
                marginTop: 2,
              }}
            >
              {`${draftStats.sets} completed working sets  /  ${formatTonnage(draftStats.volumeKg, unit).compact}  /  ${formatDuration(Math.max(1, Math.round(elapsedSeconds / 60)))}`}
            </Text>
          </View>

          <TextInput
            testID="finish-notes-input"
            accessibilityLabel="Workout session notes"
            accessibilityHint="Optional notes about energy, sleep, or technique"
            placeholder="Optional session notes (sleep, pump, bar speed)…"
            placeholderTextColor={palette.inkTertiary}
            value={sessionNotes}
            onChangeText={setSessionNotes}
            style={[
              styles.noteInput,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                color: palette.inkPrimary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.body.fontSize,
                paddingHorizontal: spacing.md,
              },
            ]}
          />

          <TactileButton
            testID="finish-confirm-save-btn"
            label={saving ? 'Saving…' : 'Save & Review Workout'}
            variant="primary"
            disabled={saving}
            onPress={() => void handleSaveWorkout()}
          />

          <TactileButton
            testID="finish-discard-btn"
            label={confirmDiscard ? 'Tap again to permanently discard session' : 'Discard Workout'}
            variant="secondary"
            onPress={() => void handleDiscard()}
          />
        </View>
      )}
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  celebrateHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryCard: {
    borderWidth: 1,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  noteInput: {
    borderWidth: 1,
    minHeight: 48,
  },
  twoUp: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexCol: {
    flex: 1,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
