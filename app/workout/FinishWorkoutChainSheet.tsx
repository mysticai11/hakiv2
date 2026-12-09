import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { loadModes, tapeReview } from '../../src/domain';
import { getWorkingSetsCount } from '../../src/domain/analytics';
import { formatDuration, formatTonnage, plural } from '../../src/domain/formatters';
import type { WorkoutRecord } from '../../src/domain/types';
import {
  ArchivalPixelSeal,
  EarnedVfxBurst,
  EditorialSheet,
  RestPacingStrip,
  TactileButton,
} from '../../src/kit';
import { Press } from '../../src/motion';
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
 * 2-Stage Finish Workout Chain (Unified EditorialSheet):
 * 1. Review & Save: Clear Adjust Duration (-15m / -5m / +5m) vs Completion Time (-15m / Set to Now),
 *    session notes, and visually separated crimson 2-step Discard Workout.
 * 2. Earned Summary Celebration: Volume, working sets, PRs, Tape Review, RestPacingStrip,
 *    ArchivalPixelSeal, and 1-tap Share Day Poster CTA.
 */
export function FinishWorkoutChainSheet({
  visible,
  elapsedSeconds,
  onDismiss,
  onCompletedDone,
  onShareDayPoster,
}: FinishWorkoutChainSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const finishWorkout = useActiveSessionStore((s) => s.finishWorkout);
  const discardWorkout = useActiveSessionStore((s) => s.discardWorkout);
  const clearCompletedSummary = useActiveSessionStore((s) => s.clearCompletedSummary);
  const lastCompletedSummary = useActiveSessionStore((s) => s.lastCompletedSummary);

  const [sessionNotes, setSessionNotes] = useState('');
  const [durationOffsetMin, setDurationOffsetMin] = useState(0);
  const [completedBackMin, setCompletedBackMin] = useState(0);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmNotesClose, setConfirmNotesClose] = useState(false);
  const [saving, setSaving] = useState(false);
  const [vfxCount, setVfxCount] = useState(0);

  useEffect(() => {
    if (visible) {
      setDurationOffsetMin(0);
      setCompletedBackMin(0);
      setConfirmDiscard(false);
      setConfirmNotesClose(false);
    }
  }, [visible]);

  const rawDurationMinutes = Math.max(1, Math.min(360, Math.round(elapsedSeconds / 60)));
  const resolvedDurationMinutes = Math.max(1, Math.min(360, rawDurationMinutes + durationOffsetMin));
  const resolvedCompletedAtMs = Date.now() - completedBackMin * 60_000;
  const completedTimeLabel =
    completedBackMin === 0
      ? 'Now'
      : new Date(resolvedCompletedAtMs).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

  const draftStats = useMemo(() => {
    if (!activeSession) return { sets: 0, volumeKg: 0 };
    const workingSets = activeSession.exercises.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => s.isCompleted && s.setType !== 'warmup').length,
      0
    );
    const completedSnapshot: WorkoutRecord = {
      id: activeSession.id,
      profileId: activeSession.profileId,
      dateKey: activeSession.dateKey,
      name: activeSession.name,
      durationMinutes: resolvedDurationMinutes,
      exercises: activeSession.exercises.map((ex) => ({
        ...ex,
        sets: ex.sets.filter((s) => s.isCompleted),
      })),
    };
    const volumeKg = loadModes.getWorkoutTonnageWithModes(completedSnapshot, {
      customExercises: profile?.customExercises ?? [],
      weights: profile?.weights ?? [],
      dateKey: activeSession.dateKey,
    });
    return { sets: workingSets, volumeKg };
  }, [activeSession, profile?.customExercises, profile?.weights, resolvedDurationMinutes]);

  const savedTonnageKg = useMemo(() => {
    if (!lastCompletedSummary) return 0;
    return loadModes.getWorkoutTonnageWithModes(lastCompletedSummary.workout, {
      customExercises: profile?.customExercises ?? [],
      weights: profile?.weights ?? [],
      dateKey: lastCompletedSummary.workout.dateKey,
    });
  }, [lastCompletedSummary, profile?.customExercises, profile?.weights]);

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
    if (saving || !activeSession || draftStats.sets === 0) return;
    setSaving(true);
    try {
      const nowMs = Date.now();
      const summary = await finishWorkout({
        notes: sessionNotes.trim() || undefined,
        overrideDurationMinutes: durationOffsetMin !== 0 ? resolvedDurationMinutes : undefined,
        overrideCompletedAtMs:
          completedBackMin > 0 ? Math.min(nowMs, nowMs - completedBackMin * 60_000) : undefined,
        nowMs,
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
      title={showCelebration ? lastCompletedSummary?.workout.name : 'Finish workout?'}
      subtitle={
        showCelebration
          ? 'Session recorded to your training log'
          : `${plural(draftStats.sets, 'completed working set')}   ${formatTonnage(draftStats.volumeKg, unit).compact}   ${formatDuration(resolvedDurationMinutes)}`
      }
      onDismiss={() => {
        setConfirmDiscard(false);
        if (showCelebration) {
          clearCompletedSummary();
          onCompletedDone();
          return;
        }
        if (sessionNotes.trim().length > 0 && !confirmNotesClose) {
          haptics.warning();
          setConfirmNotesClose(true);
          return;
        }
        setConfirmNotesClose(false);
        onDismiss();
      }}
      detents={['auto', 0.88]}
      testID="finish-workout-chain-sheet"
    >
      {showCelebration && lastCompletedSummary ? (
        <View style={{ gap: spacing.md }}>
          <View style={styles.celebrateHead}>
            <Text
              style={{
                color: palette.sage,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              SESSION RECORDED
            </Text>
            <EarnedVfxBurst
              testID="finish-celebration-vfx"
              tier={lastCompletedSummary.prCount > 0 ? 2 : 3}
              triggerCount={vfxCount}
              size={48}
            />
          </View>

          <View
            style={[
              styles.summaryCard,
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
                  {formatTonnage(savedTonnageKg, unit).compact}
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
          <View
            style={[
              styles.durationRow,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.sm,
                gap: spacing.xs,
              },
            ]}
          >
            <View style={styles.flexCol}>
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                ADJUST DURATION
              </Text>
              <Text testID="finish-duration-value" style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.rowTitle.fontSize }]}>
                {formatDuration(resolvedDurationMinutes)}
              </Text>
            </View>
            <TactileButton
              testID="finish-duration-minus15-btn"
              label="-15m"
              variant="stepper"
              accessibilityLabel="Subtract 15 minutes from workout duration"
              onPress={() => setDurationOffsetMin((d) => Math.max(1 - rawDurationMinutes, d - 15))}
            />
            <TactileButton
              testID="finish-duration-minus-btn"
              label="-5m"
              variant="stepper"
              accessibilityLabel="Subtract 5 minutes from workout duration"
              onPress={() => setDurationOffsetMin((d) => Math.max(1 - rawDurationMinutes, d - 5))}
            />
            <TactileButton
              testID="finish-duration-plus-btn"
              label="+5m"
              variant="stepper"
              accessibilityLabel="Add 5 minutes to workout duration"
              onPress={() => setDurationOffsetMin((d) => Math.min(360 - rawDurationMinutes, d + 5))}
            />
          </View>

          <View
            style={[
              styles.durationRow,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.sm,
                gap: spacing.xs,
              },
            ]}
          >
            <View style={styles.flexCol}>
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                COMPLETION TIME
              </Text>
              <Text testID="finish-completed-time-value" style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.rowTitle.fontSize }]}>
                {completedTimeLabel}
              </Text>
            </View>
            <TactileButton
              testID="finish-time-earlier-btn"
              label="-15m"
              variant="stepper"
              accessibilityLabel="Set completion time 15 minutes earlier"
              onPress={() => setCompletedBackMin((m) => Math.min(720, m + 15))}
            />
            <TactileButton
              testID="finish-time-now-btn"
              label="Set to Now"
              variant="stepper"
              accessibilityLabel="Reset completion time to now"
              onPress={() => setCompletedBackMin(0)}
            />
          </View>

          {draftStats.sets === 0 ? (
            <Text
              testID="finish-empty-warning"
              style={{
                color: palette.danger,
                fontFamily: fonts.sansMedium,
                fontSize: typeScale.meta.fontSize,
              }}
            >
              Log at least 1 completed working set before saving, or discard this session.
            </Text>
          ) : null}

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

          {confirmNotesClose ? (
            <View
              testID="finish-notes-discard-banner"
              style={[
                styles.twoUp,
                {
                  backgroundColor: palette.dangerSoft,
                  borderRadius: radii.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  gap: spacing.sm,
                },
              ]}
            >
              <Text style={{ flex: 1, color: palette.danger, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                Discard unsaved session notes?
              </Text>
              <TactileButton
                testID="finish-keep-notes-btn"
                label="Keep"
                variant="secondary"
                onPress={() => setConfirmNotesClose(false)}
              />
              <TactileButton
                testID="finish-discard-notes-btn"
                label="Close"
                variant="danger"
                onPress={() => {
                  setSessionNotes('');
                  setConfirmNotesClose(false);
                  onDismiss();
                }}
              />
            </View>
          ) : null}

          <TactileButton
            testID="finish-confirm-save-btn"
            label={saving ? 'Saving…' : 'Save & Finish Workout'}
            variant="primary"
            disabled={saving || draftStats.sets === 0}
            onPress={() => void handleSaveWorkout()}
          />

          <View
            style={[
              styles.discardWrap,
              {
                borderTopColor: palette.hairline,
                paddingTop: spacing.md,
                marginTop: spacing.xs,
              },
            ]}
          >
            <Press
              testID="finish-discard-btn"
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel={
                confirmDiscard
                  ? `Confirm discarding ${plural(draftStats.sets, 'set')}`
                  : 'Discard workout'
              }
              onPress={() => void handleDiscard()}
              style={[
                styles.discardLink,
                {
                  minHeight: targets.stepper,
                  paddingHorizontal: spacing.lg,
                  borderRadius: radii.md,
                  backgroundColor: confirmDiscard ? palette.dangerSoft : 'transparent',
                  borderColor: confirmDiscard ? palette.dangerBorder : 'transparent',
                  borderWidth: 1,
                },
              ]}
            >
              <Text
                style={{
                  color: palette.danger,
                  fontFamily: confirmDiscard ? fonts.sansSemiBold : fonts.sansMedium,
                  fontSize: typeScale.meta.fontSize,
                  textAlign: 'center',
                }}
              >
                {confirmDiscard
                  ? `Discard ${draftStats.sets} ${draftStats.sets === 1 ? 'set' : 'sets'}? This cannot be undone.`
                  : 'Discard Workout'}
              </Text>
            </Press>
          </View>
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
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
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
  discardWrap: {
    borderTopWidth: 1,
    alignItems: 'center',
  },
  discardLink: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
