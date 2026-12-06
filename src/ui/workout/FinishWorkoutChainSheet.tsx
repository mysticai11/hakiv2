import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  computeWorkoutVolumeKg,
  getWorkingSetsCount,
  isWorkingSet,
} from '../../domain/analytics';
import {
  formatDateShort,
  formatDuration,
  formatSetSummary,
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
import { VernierRuler } from '../controls/VernierRuler';
import { CheckIcon, PlusIcon, ShareIcon } from '../icons/HakiIcons';
import { CustomKeypad } from '../keypad/CustomKeypad';
import type { KeypadDraftState } from '../keypad/keypadLogic';
import { SharePosterContent } from '../posters/SharePosterSheet';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface FinishWorkoutChainSheetProps {
  readonly visible: boolean;
  readonly onCancel: () => void;
  readonly onCompleteDismiss: () => void;
  readonly onDiscardComplete: () => void;
}

type SheetStage = 'review' | 'complete' | 'share';

/**
 * Continuous 3-Stage Finish Chain (`Review & Lock -> Session Complete -> Share Poster`):
 * - Stays inside a SINGLE mounted `SheetScaffold`/`TrueSheet` instance so 0 frames of `Today`
 *   ever flash between saving, celebrating, and sharing.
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
  const finishWorkout = useActiveSessionStore((s) => s.finishWorkout);
  const discardWorkout = useActiveSessionStore((s) => s.discardWorkout);
  const clearCompletedSummary = useActiveSessionStore((s) => s.clearCompletedSummary);

  const [stage, setStage] = useState<SheetStage>('review');
  const [durationMinutes, setDurationMinutes] = useState<number>(1);
  const [keypadOpen, setKeypadOpen] = useState<boolean>(false);
  const [durationBuffer, setDurationBuffer] = useState<string>('1');
  const [durationOverwrite, setDurationOverwrite] = useState<boolean>(true);
  const [notesExpanded, setNotesExpanded] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [sessionEffort, setSessionEffort] = useState<number | null>(null);
  const [discardArmed, setDiscardArmed] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [completedSummary, setCompletedSummary] = useState<CompletedWorkoutSummary | null>(null);
  const discardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevVisibleRef = useRef<boolean>(false);

  useEffect(() => {
    const justOpened = visible && !prevVisibleRef.current;
    prevVisibleRef.current = visible;
    if (justOpened && activeSession) {
      const computed = Math.max(1, computeSessionDurationMinutes(activeSession, Date.now()));
      setStage('review');
      setDurationMinutes(computed);
      setDurationBuffer(String(computed));
      setDurationOverwrite(true);
      setKeypadOpen(false);
      setNotes(activeSession.notes ?? '');
      setSessionEffort(null);
      setNotesExpanded(Boolean(activeSession.notes && activeSession.notes.trim().length > 0));
      setDiscardArmed(false);
      setCompletedSummary(null);
      setSaveError(null);
      setSaving(false);
    }
    return () => {
      if (discardTimerRef.current) {
        clearTimeout(discardTimerRef.current);
        discardTimerRef.current = null;
      }
    };
  }, [visible, activeSession]);

  const setDuration = (mins: number): void => {
    const clamped = Math.max(1, Math.min(240, Math.round(mins)));
    setDurationMinutes(clamped);
    setDurationBuffer(String(clamped));
  };

  const handleKeypadDigit = (key: string): void => {
    if (key === '.') return;
    const nextBuf = durationOverwrite ? key : (durationBuffer + key).slice(0, 3);
    setDurationOverwrite(false);
    setDurationBuffer(nextBuf);
    const parsed = Number(nextBuf);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setDurationMinutes(Math.min(240, Math.floor(parsed)));
    }
  };

  const handleKeypadBackspace = (clearAll?: boolean): void => {
    if (clearAll) {
      setDurationBuffer('');
      setDurationOverwrite(false);
      return;
    }
    const nextBuf = durationOverwrite ? '' : durationBuffer.slice(0, -1);
    setDurationOverwrite(false);
    setDurationBuffer(nextBuf);
    const parsed = Number(nextBuf);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setDurationMinutes(Math.min(240, Math.floor(parsed)));
    }
  };

  const handleKeypadStep = (direction: 1 | -1): void => {
    const next = direction === 1 ? snapDurationPlus5(durationMinutes) : snapDurationMinus5(durationMinutes);
    setDuration(next);
    setDurationOverwrite(true);
  };

  const durationKeypadDraft = useMemo<KeypadDraftState>(
    () => ({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'reps',
      weightText: '',
      repsText: durationBuffer,
      freshWeight: false,
      freshReps: durationOverwrite,
      isBodyweight: true,
      rir: null,
      validationBanner: null,
    }),
    [durationBuffer, durationOverwrite]
  );

  if (!visible) return null;

  const handleSave = async (): Promise<void> => {
    if (saving || !activeSession) return;
    setSaving(true);
    setSaveError(null);
    setDiscardArmed(false);
    setKeypadOpen(false);
    try {
      const result = await finishWorkout({
        overrideDurationMinutes: durationMinutes,
        notes: [
          notes.trim(),
          ...(sessionEffort === null ? [] : [`Session effort: ${sessionEffort}/10`]),
        ]
          .filter(Boolean)
          .join('\n') || undefined,
      });
      if (result) {
        if (result.prCount > 0) {
          haptics.prPulse();
        } else {
          haptics.workoutSaved();
        }
        setCompletedSummary(result);
        setStage('complete');
      } else {
        haptics.destructiveConfirm();
        setSaveError('Could not save workout. Please try again.');
      }
    } catch (err) {
      haptics.destructiveConfirm();
      setSaveError(
        err instanceof Error ? err.message : 'Could not save workout. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardPress = async (): Promise<void> => {
    if (!discardArmed) {
      haptics.lightTick();
      setDiscardArmed(true);
      if (discardTimerRef.current) clearTimeout(discardTimerRef.current);
      discardTimerRef.current = setTimeout(() => {
        setDiscardArmed(false);
      }, 3500);
      return;
    }
    if (discardTimerRef.current) {
      clearTimeout(discardTimerRef.current);
      discardTimerRef.current = null;
    }
    haptics.destructiveConfirm();
    await discardWorkout();
    onDiscardComplete();
  };

  const handleDone = (): void => {
    clearCompletedSummary();
    onCompleteDismiss();
  };

  const handleRequestClose = (): void => {
    if (stage === 'complete' || stage === 'share') {
      handleDone();
      return;
    }
    onCancel();
  };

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
  const previewTonnage = previewRecord
    ? formatTonnage(computeWorkoutVolumeKg(previewRecord), unit)
    : null;
  const shortSession = isShortSessionDuration(durationMinutes);

  const savedPrRows = completedSummary
    ? completedSummary.workout.exercises.flatMap((ex) =>
        ex.sets
          .filter((s) => isWorkingSet(s) && s.isPR)
          .map((s) => ({
            id: `${ex.id}_${s.id}`,
            name: ex.name,
            summary: formatSetSummary(
              { weightKg: s.weightKg, reps: s.reps },
              Boolean(ex.bodyweight),
              unit
            ),
          }))
      )
    : [];

  const completedWorkingSets = completedSummary
    ? getWorkingSetsCount(completedSummary.workout)
    : 0;
  const completedTonnage = completedSummary
    ? formatTonnage(computeWorkoutVolumeKg(completedSummary.workout), unit, {
        compactTonnes: true,
      }).compact
    : '0';

  const sheetTitle =
    stage === 'share'
      ? 'Share Poster'
      : stage === 'complete'
        ? 'Session Complete'
        : 'Finish Session';
  const sheetSubtitle =
    (stage === 'complete' || stage === 'share') && completedSummary
      ? `${completedSummary.workout.name} · ${formatDateShort(completedSummary.workout.dateKey)}`
      : activeSession
        ? `${activeSession.name} · ${formatDateShort(activeSession.dateKey)}`
        : undefined;

  const renderFooter = (): React.ReactNode => {
    if (stage === 'share') {
      return null;
    }

    if (stage === 'complete') {
      return (
        <View style={styles.dualFooterRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done and return to Today"
            onPress={() => {
              haptics.lightTick();
              handleDone();
            }}
            style={({ pressed }) => [
              styles.discardBtn,
              {
                backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                borderRadius: tokens.radius.md,
                borderColor: tokens.color.border.hairline,
                borderWidth: 1,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.discardBtnText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Done
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share workout poster"
            onPress={() => {
              haptics.confirm();
              setStage('share');
            }}
            style={({ pressed }) => [
              styles.saveBtn,
              styles.shareCtaRow,
              {
                backgroundColor: pressed
                  ? tokens.color.bg.surface2
                  : tokens.color.control.primaryBg,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <ShareIcon size={16} color={tokens.color.control.primaryInk} />
            <Text
              numberOfLines={1}
              style={[
                styles.saveBtnText,
                {
                  color: tokens.color.control.primaryInk,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              Share Poster
            </Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.dualFooterRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            discardArmed ? 'Confirm discard session permanently' : 'Discard workout'
          }
          disabled={saving}
          onPress={() => void handleDiscardPress()}
          style={({ pressed }) => [
            styles.discardBtn,
            {
              backgroundColor: discardArmed
                ? tokens.color.semantic.danger
                : pressed
                  ? tokens.color.bg.surface2
                  : tokens.color.bg.well,
              borderRadius: tokens.radius.md,
              boxShadow: discardArmed ? tokens.shadow.surface : tokens.shadow.well,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.discardBtnText,
              {
                color: discardArmed
                  ? tokens.color.accent.onEmber
                  : tokens.color.semantic.danger,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            {discardArmed ? 'Confirm?' : 'Discard'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save workout session"
          disabled={saving}
          onPress={() => void handleSave()}
          style={({ pressed }) => [
            styles.saveBtn,
            {
              backgroundColor: saving
                ? tokens.color.bg.surface2
                : pressed
                  ? tokens.color.bg.surface2
                  : tokens.color.control.primaryBg,
              borderRadius: tokens.radius.md,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.saveBtnText,
              {
                color: saving ? tokens.color.text.muted : tokens.color.control.primaryInk,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            {saving ? 'Saving…' : 'Save Session'}
          </Text>
        </Pressable>
      </View>
    );
  };

  return (
    <SheetScaffold
      visible={visible}
      title={sheetTitle}
      subtitle={sheetSubtitle}
      persistentBackdrop
      compactHeader={stage === 'share'}
      onClose={handleRequestClose}
      footer={renderFooter()}
    >
      {stage === 'review' && (
        <View style={styles.bodyStack}>
          {saveError && (
            <View
              accessibilityRole="alert"
              style={[
                styles.captionStrip,
                {
                  backgroundColor: tokens.color.semantic.dangerSoft,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            >
              <View
                style={[
                  styles.captionBar,
                  { backgroundColor: tokens.color.semantic.danger },
                ]}
              />
              <Text
                style={[
                  styles.captionCopy,
                  {
                    color: tokens.color.semantic.danger,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.medium,
                  },
                ]}
              >
                {saveError}
              </Text>
            </View>
          )}

          {/* Borderless 3-Column Summary (SETS | KG/LB | MIN) */}
          <View
            style={[
              styles.summaryStrip,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.well,
              },
            ]}
          >
            <View style={styles.summaryCell}>
              <Text
                style={[
                  styles.cellLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                SETS
              </Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {previewWorkingSets}
              </Text>
            </View>

            <View
              style={[styles.cellDivider, { backgroundColor: tokens.color.border.hairline }]}
            />

            <View style={styles.summaryCell}>
              <Text
                style={[
                  styles.cellLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {unit.toUpperCase()}
              </Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {previewTonnage?.value ?? '0'}
              </Text>
            </View>

            <View
              style={[styles.cellDivider, { backgroundColor: tokens.color.border.hairline }]}
            />

            <View style={styles.summaryCell}>
              <Text
                style={[
                  styles.cellLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                MIN
              </Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {durationMinutes}
              </Text>
            </View>
          </View>

          <View style={styles.effortSection}>
            <Text
              style={[
                styles.effortLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              SESSION EFFORT
            </Text>
            <View style={styles.effortChoices}>
              {Array.from({ length: 10 }, (_, index) => {
                const effort = index + 1;
                const selected = sessionEffort === effort;
                return (
                  <Pressable
                    key={effort}
                    accessibilityRole="radio"
                    accessibilityLabel={`Session effort ${effort} out of 10`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      haptics.lightTick();
                      setSessionEffort(effort);
                    }}
                    style={[
                      styles.effortChoice,
                      {
                        backgroundColor: selected
                          ? tokens.color.accent.emberTint
                          : tokens.color.bg.surface2,
                        borderColor: selected
                          ? tokens.color.accent.ember
                          : tokens.color.border.hairline,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.effortChoiceText,
                        {
                          color: selected
                            ? tokens.color.accent.ember
                            : tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {effort}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Hardware Duration Dial + Steppers + Tappable Numeric Readout */}
          <View style={styles.durationSection}>
            <View style={styles.durationHeaderRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Subtract 5 minutes"
                disabled={durationMinutes <= 1}
                onPress={() => {
                  haptics.clockTick();
                  setDuration(snapDurationMinus5(durationMinutes));
                }}
                style={({ pressed }) => [
                  styles.stepBtn,
                  {
                    backgroundColor: pressed
                      ? tokens.color.bg.well
                      : tokens.color.bg.surface2,
                    borderRadius: tokens.radius.sm,
                    opacity: durationMinutes <= 1 ? 0.45 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.stepBtnText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  −5m
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit duration with keypad"
                onPress={() => {
                  haptics.lightTick();
                  setDurationBuffer(String(durationMinutes));
                  setDurationOverwrite(true);
                  setKeypadOpen((prev) => !prev);
                }}
                style={({ pressed }) => [
                  styles.durationReadoutBtn,
                  {
                    backgroundColor: keypadOpen
                      ? tokens.color.bg.surface2
                      : pressed
                        ? tokens.color.bg.well
                        : 'transparent',
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.durationReadoutNum,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {formatDuration(durationMinutes)}
                </Text>
                <Text
                  style={[
                    styles.durationHint,
                    {
                      color: keypadOpen
                        ? tokens.color.accent.ember
                        : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {keypadOpen ? 'KEYPAD ACTIVE' : 'SLIDE OR TAP'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add 5 minutes"
                onPress={() => {
                  haptics.clockTick();
                  setDuration(snapDurationPlus5(durationMinutes));
                }}
                style={({ pressed }) => [
                  styles.stepBtn,
                  {
                    backgroundColor: pressed
                      ? tokens.color.bg.well
                      : tokens.color.bg.surface2,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.stepBtnText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  +5m
                </Text>
              </Pressable>
            </View>

            <VernierRuler
              value={durationMinutes}
              min={1}
              max={240}
              step={1}
              majorEvery={5}
              pxPerStep={12}
              height={48}
              accessibilityLabel="Session duration vernier dial in minutes"
              onChange={(nextVal) => {
                setDuration(nextVal);
                setDurationOverwrite(true);
              }}
            />

            {keypadOpen && (
              <View
                style={[
                  styles.inlineKeypadWrap,
                  { borderRadius: tokens.radius.md },
                ]}
              >
                <CustomKeypad
                  draft={durationKeypadDraft}
                  unit={unit}
                  stepValue={5}
                  isSetAlreadyLogged={false}
                  hideRirBar
                  confirmLabel="SET"
                  setBadgeLabel="MIN"
                  onDigit={handleKeypadDigit}
                  onBackspace={handleKeypadBackspace}
                  onStep={handleKeypadStep}
                  onSwitchField={() => undefined}
                  onSelectRir={() => undefined}
                  onLogSet={() => {
                    haptics.lightTick();
                    setKeypadOpen(false);
                  }}
                  onDismiss={() => setKeypadOpen(false)}
                />
              </View>
            )}

            {/* Quiet non-blocking < 10 min caption strip (no orange alert box) */}
            {shortSession && (
              <View
                style={[
                  styles.captionStrip,
                  {
                    backgroundColor: tokens.color.accent.emberTint,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <View
                  style={[
                    styles.captionBar,
                    { backgroundColor: tokens.color.accent.ember },
                  ]}
                />
                <Text
                  style={[
                    styles.captionCopy,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  Short session under 10 min — slide the dial if you trained longer.
                </Text>
              </View>
            )}
          </View>

          {/* Collapsed 1-Line Optional Note */}
          {!notesExpanded ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add session note"
              onPress={() => {
                haptics.lightTick();
                setNotesExpanded(true);
              }}
              style={({ pressed }) => [
                styles.collapsedNoteRow,
                {
                  backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: tokens.color.border.hairline,
                },
              ]}
            >
              <PlusIcon size={15} color={tokens.color.text.muted} />
              <Text
                style={[
                  styles.collapsedNoteText,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.medium,
                  },
                ]}
              >
                Add session note
              </Text>
            </Pressable>
          ) : (
            <TextInput
              accessibilityLabel="Session notes"
              placeholder="Bar speed, grip, energy…"
              placeholderTextColor={tokens.color.text.muted}
              multiline
              numberOfLines={2}
              value={notes}
              onChangeText={setNotes}
              style={[
                styles.notesInput,
                {
                  backgroundColor: tokens.color.bg.well,
                  color: tokens.color.text.primary,
                  borderRadius: tokens.radius.sm,
                  boxShadow: tokens.shadow.well,
                  fontFamily: tokens.typography.family.body,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            />
          )}
        </View>
      )}

      {stage === 'complete' && completedSummary && (
        <View style={styles.bodyStack}>
          {/* Monumental Done. Celebration Block */}
          <View style={styles.completeHero}>
            <View
              style={[
                styles.savedCheckBadge,
                { backgroundColor: tokens.color.accent.emberTint },
              ]}
            >
              <CheckIcon size={18} color={tokens.color.accent.ember} strokeWidth={2.5} />
            </View>
            <View style={styles.completeHeroText}>
              <Text
                style={[
                  styles.completeHeadline,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                Done.
              </Text>
              <Text
                style={[
                  styles.completeSubline,
                  {
                    color:
                      completedSummary.prCount > 0
                        ? tokens.color.accent.ember
                        : tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {completedSummary.prCount > 0
                  ? completedSummary.prCount === 1
                    ? 'SAVED · 1 NEW PERSONAL RECORD'
                    : `SAVED · ${completedSummary.prCount} NEW PERSONAL RECORDS`
                  : 'SAVED TO OFFLINE VAULT'}
              </Text>
            </View>
          </View>

          {/* 3-Column Completed Telemetry Strip (TIME | SETS | VOLUME) */}
          <View
            style={[
              styles.summaryStrip,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                borderColor: tokens.color.border.hairline,
                borderWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            <View style={styles.summaryCell}>
              <Text
                style={[
                  styles.cellLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                TIME
              </Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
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
              <Text
                style={[
                  styles.cellLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                SETS
              </Text>
              <Text
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {completedWorkingSets}
              </Text>
            </View>

            <View
              style={[styles.cellDivider, { backgroundColor: tokens.color.border.hairline }]}
            />

            <View style={styles.summaryCell}>
              <Text
                style={[
                  styles.cellLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                VOLUME
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[
                  styles.cellValue,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {completedTonnage}
              </Text>
            </View>
          </View>

          {savedPrRows.length > 0 && (
            <View
              style={[
                styles.savedBanner,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderRadius: tokens.radius.md,
                  borderColor: tokens.color.border.hairline,
                  borderWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Text
                style={[
                  styles.savedStatusText,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                PERSONAL RECORDS
              </Text>
              <View
                style={[
                  styles.prList,
                  { borderTopColor: tokens.color.border.hairline },
                ]}
              >
                {savedPrRows.slice(0, 4).map((pr) => (
                  <View key={pr.id} style={styles.prRow}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.prName,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      {pr.name}
                    </Text>
                    <Text
                      style={[
                        styles.prVal,
                        {
                          color: tokens.color.accent.ember,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {pr.summary}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {stage === 'share' && completedSummary && (
        <View style={styles.bodyStack}>
          <SharePosterContent workout={completedSummary.workout} onDone={handleDone} />
        </View>
      )}
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  bodyStack: {
    gap: 14,
  },
  dualFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  shareCtaRow: {
    flexDirection: 'row',
    gap: 8,
  },
  discardBtn: {
    flex: 3,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  discardBtnText: {
    fontSize: 14,
  },
  saveBtn: {
    flex: 7,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  saveBtnText: {
    fontSize: 15,
    letterSpacing: 0.2,
  },
  completeHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  completeHeroText: {
    flex: 1,
    gap: 2,
  },
  completeHeadline: {
    fontSize: 28,
    letterSpacing: -0.6,
  },
  completeSubline: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  summaryCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  cellDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  cellLabel: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  cellValue: {
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  durationSection: {
    gap: 10,
  },
  effortSection: {
    gap: 8,
  },
  effortLabel: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  effortChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
  },
  effortChoice: {
    width: 29,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 16,
  },
  effortChoiceText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  durationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepBtn: {
    width: 58,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  durationReadoutBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 1,
  },
  durationReadoutNum: {
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  durationHint: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  inlineKeypadWrap: {
    overflow: 'hidden',
  },
  captionStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  captionBar: {
    width: 2,
  },
  captionCopy: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 11,
    fontSize: 12,
    lineHeight: 17,
  },
  collapsedNoteRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  collapsedNoteText: {
    fontSize: 14,
  },
  notesInput: {
    minHeight: 68,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  savedBanner: {
    padding: 14,
    gap: 10,
  },
  savedCheckBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedStatusText: {
    fontSize: 11,
    letterSpacing: 0.9,
  },
  prList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    gap: 6,
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  prName: {
    flex: 1,
    fontSize: 13,
  },
  prVal: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
