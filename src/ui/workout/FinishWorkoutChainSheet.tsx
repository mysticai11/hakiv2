import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import {
  computeWorkoutVolumeKg,
  getTopMuscles,
  getWorkingSetsCount,
} from '../../domain/analytics';
import {
  formatDateShort,
  formatDuration,
  formatMuscleLabel,
  formatSetCount,
  formatTonnage,
} from '../../domain/formatters';
import { computeSessionDurationMinutes } from '../../domain/timers';
import {
  isShortSessionDuration,
  snapDurationMinus5,
  snapDurationPlus5,
} from '../../domain/workout';
import { haptics } from '../../native/haptics';
import {
  useActiveSessionStore,
  type CompletedWorkoutSummary,
} from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import { SharePosterContent } from '../posters/SharePosterSheet';
import { Button } from '../primitives/Button';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface FinishWorkoutChainSheetProps {
  readonly visible: boolean;
  readonly onCancel: () => void;
  readonly onCompleteDismiss: () => void;
  readonly onDiscardComplete: () => void;
}

type SheetPhase = 'review' | 'confirm_discard' | 'complete' | 'share';

/**
 * Persistent Modal Transition Chain (`Finish Workout -> Session Complete -> Share`):
 * - Keeps all 3 steps inside a SINGLE mounted `SheetScaffold`/`TrueSheet` instance
 *   so 0 frames of `Today` ever flash between Finish, Session Complete, and Share!
 * - Implements `+5` snapping (`1 -> 5 -> 10 -> 15`), clamped `-5` floor at `1`, direct
 *   numeric duration entry, actionable `Short session` copy (`< 10 min`), and explicit
 *   crimson `Discard workout` confirmation.
 */
export function FinishWorkoutChainSheet({
  visible,
  onCancel,
  onCompleteDismiss,
  onDiscardComplete,
}: FinishWorkoutChainSheetProps): React.JSX.Element | null {
  const tokens = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const customExercises = useActiveSessionStore((s) => s.profile?.customExercises ?? []);
  const finishWorkout = useActiveSessionStore((s) => s.finishWorkout);
  const discardWorkout = useActiveSessionStore((s) => s.discardWorkout);
  const clearCompletedSummary = useActiveSessionStore((s) => s.clearCompletedSummary);

  const [phase, setPhase] = useState<SheetPhase>('review');
  const [durationMinutes, setDurationMinutes] = useState<number>(1);
  const [durationInputText, setDurationInputText] = useState<string>('1');
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [completedSummary, setCompletedSummary] = useState<CompletedWorkoutSummary | null>(null);

  useEffect(() => {
    if (visible && activeSession) {
      const computed = Math.max(1, computeSessionDurationMinutes(activeSession, Date.now()));
      setPhase('review');
      setDurationMinutes(computed);
      setDurationInputText(String(computed));
      setNotes(activeSession.notes ?? '');
      setCompletedSummary(null);
      setSaving(false);
    }
  }, [visible, activeSession]);

  if (!visible) return null;

  const setDuration = (mins: number): void => {
    const clamped = Math.max(1, Math.min(480, Math.floor(mins)));
    setDurationMinutes(clamped);
    setDurationInputText(String(clamped));
  };

  const handleDirectDurationChange = (text: string): void => {
    const digits = text.replace(/[^0-9]/g, '').slice(0, 3);
    setDurationInputText(digits);
    const parsed = Number(digits);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setDurationMinutes(Math.min(480, parsed));
    }
  };

  const handleSave = async (): Promise<void> => {
    if (saving || !activeSession) return;
    setSaving(true);
    const result = await finishWorkout({
      overrideDurationMinutes: durationMinutes,
      notes: notes.trim() || undefined,
    });
    setSaving(false);
    if (result) {
      if (result.prCount > 0) {
        haptics.personalRecord();
      } else {
        haptics.workoutSaved();
      }
      setCompletedSummary(result);
      setPhase('complete');
    }
  };

  const handleConfirmDiscard = async (): Promise<void> => {
    haptics.destructiveConfirm();
    await discardWorkout();
    onDiscardComplete();
  };

  const handleDone = (): void => {
    clearCompletedSummary();
    onCompleteDismiss();
  };

  const handleRequestClose = (): void => {
    if (phase === 'share') {
      setPhase('complete');
      return;
    }
    if (phase === 'complete') {
      handleDone();
      return;
    }
    if (phase === 'confirm_discard') {
      setPhase('review');
      return;
    }
    onCancel();
  };

  // Compute live review stats when in review/confirm_discard
  const previewRecord = activeSession
    ? {
        id: activeSession.id,
        dateKey: activeSession.dateKey,
        name: activeSession.name,
        durationMinutes,
        exercises: activeSession.exercises,
      }
    : null;
  const previewWorkingSets = previewRecord ? getWorkingSetsCount(previewRecord) : 0;
  const previewTonnage = previewRecord ? formatTonnage(computeWorkoutVolumeKg(previewRecord), unit) : null;
  const shortSession = isShortSessionDuration(durationMinutes);

  const title =
    phase === 'share'
      ? 'Share workout poster'
      : phase === 'complete'
        ? 'Session complete'
        : phase === 'confirm_discard'
          ? 'Discard workout?'
          : 'Finish workout';

  const subtitle =
    phase === 'share'
      ? '1080px Skia PNG export'
      : phase === 'complete' && completedSummary
        ? `${completedSummary.workout.name} · ${formatDateShort(completedSummary.workout.dateKey)}`
        : activeSession
          ? `${activeSession.name} · ${formatDateShort(activeSession.dateKey)}`
          : undefined;

  const renderFooter = (): React.ReactNode => {
    if (phase === 'share') {
      return (
        <View style={styles.footerStack}>
          <Button label="Done" tier="secondary" fullWidth onPress={handleDone} />
        </View>
      );
    }

    if (phase === 'complete') {
      return (
        <View style={styles.footerStack}>
          <Button label="Done" tier="primary" fullWidth onPress={handleDone} />
          <Button
            label="Share summary poster"
            tier="secondary"
            fullWidth
            onPress={() => {
              haptics.lightTick();
              setPhase('share');
            }}
          />
        </View>
      );
    }

    if (phase === 'confirm_discard') {
      return (
        <View style={styles.footerStack}>
          <Button
            label="Discard session permanently"
            tier="destructive"
            fullWidth
            onPress={() => void handleConfirmDiscard()}
          />
          <Button
            label="Keep workout"
            tier="secondary"
            fullWidth
            onPress={() => setPhase('review')}
          />
        </View>
      );
    }

    return (
      <View style={styles.footerStack}>
        <Button
          label={saving ? 'Saving…' : 'Save workout'}
          tier="primary"
          fullWidth
          disabled={saving}
          onPress={() => void handleSave()}
        />
        <Button
          label="Discard workout"
          tier="destructive"
          fullWidth
          disabled={saving}
          onPress={() => setPhase('confirm_discard')}
        />
      </View>
    );
  };

  return (
    <SheetScaffold
      visible={visible}
      title={title}
      subtitle={subtitle}
      persistentBackdrop
      onClose={handleRequestClose}
      footer={renderFooter()}
    >
      {phase === 'review' && (
        <View style={styles.bodyStack}>
          <View
            style={[
              styles.summaryStrip,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <View style={styles.summaryCell}>
              <Text style={[styles.cellLabel, { color: tokens.color.text.muted }]}>
                Working sets
              </Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {formatSetCount(previewWorkingSets)}
              </Text>
            </View>
            <View
              style={[styles.cellDivider, { backgroundColor: tokens.color.border.hairline }]}
            />
            <View style={styles.summaryCell}>
              <Text style={[styles.cellLabel, { color: tokens.color.text.muted }]}>
                Tonnage
              </Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {previewTonnage?.compact ?? '0'}
              </Text>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
              Duration (minutes)
            </Text>
            <View style={styles.durationRow}>
              <Button
                label="−5"
                tier="secondary"
                compact
                disabled={durationMinutes <= 1}
                onPress={() => setDuration(snapDurationMinus5(durationMinutes))}
              />
              <TextInput
                accessibilityLabel="Session duration in minutes"
                keyboardType="number-pad"
                value={durationInputText}
                onChangeText={handleDirectDurationChange}
                onBlur={() => setDurationInputText(String(durationMinutes))}
                style={[
                  styles.durationInput,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderColor: tokens.color.border.strong,
                    color: tokens.color.text.primary,
                    borderRadius: tokens.radius.sm,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              />
              <Button
                label="+5"
                tier="secondary"
                compact
                onPress={() => setDuration(snapDurationPlus5(durationMinutes))}
              />
            </View>

            {shortSession && (
              <View
                style={[
                  styles.callout,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderColor: tokens.color.border.accent,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text style={[styles.calloutTitle, { color: tokens.color.accent.paused }]}>
                  Short session
                </Text>
                <Text style={[styles.calloutCopy, { color: tokens.color.text.secondary }]}>
                  Under 10 min logged. Tap +5 or type the actual time before saving so monthly totals stay accurate.
                </Text>
              </View>
            )}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
              Session notes (optional)
            </Text>
            <TextInput
              accessibilityLabel="Session notes"
              placeholder="Energy, grip, bar speed…"
              placeholderTextColor={tokens.color.text.muted}
              multiline
              numberOfLines={3}
              value={notes}
              onChangeText={setNotes}
              style={[
                styles.notesInput,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderColor: tokens.color.border.hairline,
                  color: tokens.color.text.primary,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            />
          </View>
        </View>
      )}

      {phase === 'confirm_discard' && (
        <View
          style={[
            styles.callout,
            {
              backgroundColor: tokens.color.control.destructiveBg,
              borderColor: tokens.color.control.destructiveBorder,
              borderRadius: tokens.radius.md,
            },
          ]}
        >
          <Text style={[styles.calloutTitle, { color: tokens.color.control.destructiveInk }]}>
            All sets in this session will be lost
          </Text>
          <Text style={[styles.calloutCopy, { color: tokens.color.text.secondary }]}>
            {formatSetCount(previewWorkingSets, 'working')} currently logged will not be saved to History.
          </Text>
        </View>
      )}

      {phase === 'complete' && completedSummary && (
        <View style={styles.bodyStack}>
          {completedSummary.prCount > 0 && (
            <View
              style={[
                styles.prBanner,
                {
                  backgroundColor: tokens.color.accent.emberSoft,
                  borderColor: tokens.color.border.accent,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.prBannerText,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {completedSummary.prCount === 1
                  ? '1 NEW ESTIMATED 1RM PR'
                  : `${completedSummary.prCount} NEW ESTIMATED 1RM PRS`}
              </Text>
            </View>
          )}

          <View
            style={[
              styles.summaryStrip,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <View style={styles.summaryCell}>
              <Text style={[styles.cellLabel, { color: tokens.color.text.muted }]}>Duration</Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {formatDuration(completedSummary.workout.durationMinutes)}
              </Text>
            </View>
            <View
              style={[styles.cellDivider, { backgroundColor: tokens.color.border.hairline }]}
            />
            <View style={styles.summaryCell}>
              <Text style={[styles.cellLabel, { color: tokens.color.text.muted }]}>Sets</Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {getWorkingSetsCount(completedSummary.workout)}
              </Text>
            </View>
            <View
              style={[styles.cellDivider, { backgroundColor: tokens.color.border.hairline }]}
            />
            <View style={styles.summaryCell}>
              <Text style={[styles.cellLabel, { color: tokens.color.text.muted }]}>Tonnage</Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {formatTonnage(computeWorkoutVolumeKg(completedSummary.workout), unit).compact}
              </Text>
            </View>
          </View>

          {getTopMuscles(completedSummary.workout, 3, customExercises).length > 0 && (
            <View style={styles.muscleRow}>
              <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
                Primary muscles trained
              </Text>
              <View style={styles.muscleTags}>
                {getTopMuscles(completedSummary.workout, 3, customExercises).map((m) => (
                  <View
                    key={m}
                    style={[
                      styles.muscleTag,
                      {
                        backgroundColor: tokens.color.control.secondaryBg,
                        borderColor: tokens.color.control.secondaryBorder,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <Text style={[styles.muscleTagText, { color: tokens.color.text.primary }]}>
                      {formatMuscleLabel(m)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {phase === 'share' && completedSummary && (
        <SharePosterContent workout={completedSummary.workout} onDone={handleDone} />
      )}
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  bodyStack: {
    gap: 16,
  },
  footerStack: {
    gap: 8,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  summaryCell: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  cellDivider: {
    width: 1,
    height: 30,
  },
  cellLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  cellValue: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  durationInput: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 12,
  },
  notesInput: {
    minHeight: 80,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  callout: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  calloutTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  calloutCopy: {
    fontSize: 13,
    lineHeight: 18,
  },
  prBanner: {
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  prBannerText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  muscleRow: {
    gap: 8,
  },
  muscleTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  muscleTag: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  muscleTagText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
