import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeWorkoutVolumeKg,
  getTopMuscles,
  getWorkingSetsCount,
  isWorkingSet,
} from '../../src/domain/analytics';
import {
  EMPTY_METRIC,
  formatDateShort,
  formatDuration,
  formatLoadNumber,
  formatMuscleLabel,
  formatSetCount,
  formatTonnage,
  kgToUnit,
  unitToKg,
} from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import type { WorkoutRecord } from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { ChevronLeftIcon } from '../../src/ui/icons/HakiIcons';
import { SharePosterSheet } from '../../src/ui/posters/SharePosterSheet';
import { Button } from '../../src/ui/primitives/Button';
import { PlatformKeyboardStickyView } from '../../src/ui/primitives/KeyboardShell';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';

function DetailInlineNumberInput({
  value,
  accessibilityLabel,
  inputMode,
  textColor,
  textStyle,
  containerStyle,
  onCommit,
}: {
  readonly value: string;
  readonly accessibilityLabel: string;
  readonly inputMode: 'decimal' | 'numeric';
  readonly textColor: string;
  readonly textStyle: object;
  readonly containerStyle: object;
  readonly onCommit: (raw: string) => void;
}): React.JSX.Element {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  return (
    <View style={containerStyle}>
      <TextInput
        accessibilityRole="text"
        accessibilityLabel={accessibilityLabel}
        inputMode={inputMode}
        keyboardType={inputMode === 'decimal' ? 'decimal-pad' : 'number-pad'}
        selectTextOnFocus
        maxLength={7}
        value={editing ? draft : value}
        onFocus={() => {
          setEditing(true);
          setDraft(value === EMPTY_METRIC ? '' : value);
          haptics.keyTap();
        }}
        onChangeText={(txt) => {
          setDraft(txt);
          const trimmed = txt.trim();
          if (trimmed.length > 0 && !trimmed.endsWith('.') && Number.isFinite(Number(trimmed))) {
            onCommit(txt);
          }
        }}
        onEndEditing={(e) => {
          setEditing(false);
          onCommit(e.nativeEvent.text);
        }}
        style={[textStyle, { color: textColor, textAlign: 'center', width: '100%' }]}
      />
    </View>
  );
}

/**
 * Borderless 2026 Workout Detail Screen:
 * - Read-only by default (date/time/sets editing tucked behind `Edit` mode).
 * - Recessed 3-column summary well, unboxed muscle metadata, borderless `bg.surface1`
 *   exercise ledger panels with hairline set dividers.
 * - Web-safe `KeyboardStickyView` guard so preview never throws.
 */
export function WorkoutDetailScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'WorkoutDetail'>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const updateWorkoutRecord = useActiveSessionStore((s) => s.updateWorkoutRecord);
  const deleteWorkoutRecord = useActiveSessionStore((s) => s.deleteWorkoutRecord);
  const repeatWorkoutSession = useActiveSessionStore((s) => s.repeatWorkoutSession);
  const unit = usePreferencesStore((s) => s.unit);

  const workout = useMemo(
    () => profile?.workouts.find((w) => w.id === route.params.workoutId) ?? null,
    [profile?.workouts, route.params.workoutId]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<WorkoutRecord | null>(null);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [shareVisible, setShareVisible] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setDraft(workout);
    }
  }, [workout, isEditing]);

  const current = isEditing ? draft : workout;

  if (!current) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}>
        <View style={styles.emptyBox}>
          <Text
            style={[
              styles.title,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            Workout not found
          </Text>
          <Button label="Back to History" tier="secondary" onPress={() => navigation.goBack()} />
        </View>
      </SafeAreaView>
    );
  }

  const workingSets = getWorkingSetsCount(current);
  const tonnage = formatTonnage(computeWorkoutVolumeKg(current), unit).compact;
  const topMuscles = getTopMuscles(current, 3, profile?.customExercises ?? []);

  const hasAnyInfo = current.exercises.some(
    (ex) =>
      Boolean(ex.notes?.trim()) ||
      ex.sets.some((s) => (s.rir !== null && s.rir !== undefined) || Boolean(s.isPR))
  );

  const handleEnterEdit = (): void => {
    haptics.lightTick();
    setDraft(current);
    setIsEditing(true);
  };

  const handleSaveEdit = async (): Promise<void> => {
    if (!draft) return;
    haptics.workoutSaved();
    await updateWorkoutRecord(draft);
    setIsEditing(false);
  };

  const handleCancelEdit = (): void => {
    haptics.lightTick();
    setDraft(workout);
    setIsEditing(false);
  };

  const handleRepeat = async (): Promise<void> => {
    haptics.logSet();
    const session = await repeatWorkoutSession(current, getLocalDateKey());
    navigation.navigate('WorkoutLogger', { id: session.id });
  };

  const handleConfirmDelete = async (): Promise<void> => {
    haptics.destructiveConfirm();
    setDeleteConfirmVisible(false);
    await deleteWorkoutRecord(current.id);
    navigation.goBack();
  };

  const commitDraftSetField = (
    exIdx: number,
    setIdx: number,
    field: 'weight' | 'reps',
    raw: string
  ): void => {
    const trimmed = raw.trim();
    if (field === 'weight') {
      const parsed = trimmed.length === 0 ? 0 : Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0) return;
      const nextWeightKg = parsed === 0 ? null : unitToKg(parsed, unit);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              exercises: prev.exercises.map((ex, eIdx) =>
                eIdx !== exIdx
                  ? ex
                  : {
                      ...ex,
                      sets: ex.sets.map((s, sIdx) =>
                        sIdx !== setIdx ? s : { ...s, weightKg: nextWeightKg }
                      ),
                    }
              ),
            }
          : prev
      );
      return;
    }

    const parsedReps = trimmed.length === 0 ? 0 : Math.round(Number(trimmed));
    if (!Number.isFinite(parsedReps) || parsedReps < 0 || parsedReps > 999) return;
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            exercises: prev.exercises.map((ex, eIdx) =>
              eIdx !== exIdx
                ? ex
                : {
                    ...ex,
                    sets: ex.sets.map((s, sIdx) =>
                      sIdx !== setIdx ? s : { ...s, reps: parsedReps }
                    ),
                  }
            ),
          }
        : prev
    );
  };

  const notesEditorNode = (
    <TextInput
      accessibilityLabel="Session notes"
      multiline
      numberOfLines={3}
      placeholder="Add notes…"
      placeholderTextColor={tokens.color.text.muted}
      value={current.notes ?? ''}
      onChangeText={(txt) =>
        setDraft((prev) => (prev ? { ...prev, notes: txt } : prev))
      }
      style={[
        styles.notesInput,
        {
          color: tokens.color.text.primary,
          backgroundColor: tokens.color.bg.well,
          borderRadius: tokens.radius.sm,
          boxShadow: tokens.shadow.well,
          fontFamily: tokens.typography.family.body,
          fontWeight: tokens.typography.weight.regular,
        },
      ]}
    />
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      {/* Borderless Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: tokens.color.border.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isEditing ? 'Cancel editing' : 'Back'}
          hitSlop={4}
          onPress={() => {
            if (isEditing) {
              handleCancelEdit();
            } else {
              haptics.lightTick();
              navigation.goBack();
            }
          }}
          style={styles.backBtn}
        >
          {!isEditing && <ChevronLeftIcon size={20} color={tokens.color.text.primary} />}
          <Text
            style={[
              styles.backText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            {isEditing ? 'Cancel' : 'Back'}
          </Text>
        </Pressable>

        <View style={styles.topActions}>
          {isEditing ? (
            <Button label="Save" tier="primary" compact onPress={() => void handleSaveEdit()} />
          ) : (
            <>
              <Button
                label="Share"
                tier="secondary"
                compact
                onPress={() => {
                  haptics.lightTick();
                  setShareVisible(true);
                }}
              />
              <Button label="Edit" tier="secondary" compact onPress={handleEnterEdit} />
            </>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        {/* Title & Date */}
        <View style={styles.heroBlock}>
          {isEditing ? (
            <TextInput
              accessibilityLabel="Workout title"
              value={current.name}
              onChangeText={(txt) =>
                setDraft((prev) => (prev ? { ...prev, name: txt } : prev))
              }
              style={[
                styles.titleInput,
                {
                  color: tokens.color.text.primary,
                  backgroundColor: tokens.color.bg.well,
                  borderRadius: tokens.radius.sm,
                  boxShadow: tokens.shadow.well,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            />
          ) : (
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                {
                  color: tokens.color.text.primary,
                  fontSize: tokens.typography.size.h2,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {current.name}
            </Text>
          )}

          {isEditing ? (
            <View style={styles.editMetaRow}>
              <View style={styles.editMetaField}>
                <Text
                  style={[
                    styles.fieldLabel,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  DATE (YYYY-MM-DD)
                </Text>
                <TextInput
                  accessibilityLabel="Workout date"
                  value={current.dateKey}
                  onChangeText={(txt) =>
                    setDraft((prev) => (prev ? { ...prev, dateKey: txt } : prev))
                  }
                  style={[
                    styles.metaInput,
                    {
                      color: tokens.color.text.primary,
                      backgroundColor: tokens.color.bg.well,
                      borderRadius: tokens.radius.sm,
                      boxShadow: tokens.shadow.well,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                />
              </View>
              <View style={styles.editMetaField}>
                <Text
                  style={[
                    styles.fieldLabel,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  DURATION (MIN)
                </Text>
                <TextInput
                  accessibilityLabel="Duration minutes"
                  keyboardType="number-pad"
                  value={String(current.durationMinutes)}
                  onChangeText={(txt) => {
                    const num = Number(txt.replace(/[^0-9]/g, ''));
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            durationMinutes: Number.isFinite(num) ? Math.min(480, num) : 0,
                          }
                        : prev
                    );
                  }}
                  style={[
                    styles.metaInput,
                    {
                      color: tokens.color.text.primary,
                      backgroundColor: tokens.color.bg.well,
                      borderRadius: tokens.radius.sm,
                      boxShadow: tokens.shadow.well,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                />
              </View>
            </View>
          ) : (
            <Text
              style={[
                styles.dateLine,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {topMuscles.length > 0
                ? `${formatDateShort(current.dateKey)} · ${topMuscles.map(formatMuscleLabel).join(' · ')}`
                : formatDateShort(current.dateKey)}
            </Text>
          )}
        </View>

        {/* Borderless Recessed Summary Strip */}
        <View
          style={[
            styles.summaryStrip,
            {
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.well,
            },
          ]}
        >
          <View style={styles.summaryCell}>
            <Text
              style={[
                styles.summaryLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              WORKING SETS
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {formatSetCount(workingSets)}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />
          <View style={styles.summaryCell}>
            <Text
              style={[
                styles.summaryLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              DURATION
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {formatDuration(current.durationMinutes)}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />
          <View style={styles.summaryCell}>
            <Text
              style={[
                styles.summaryLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              TONNAGE
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {tonnage}
            </Text>
          </View>
        </View>

        {/* Session Notes */}
        {(isEditing || Boolean(current.notes?.trim())) && (
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: tokens.color.bg.surface1,
                borderRadius: tokens.radius.card,
                boxShadow: tokens.shadow.surface,
              },
            ]}
          >
            <Text
              style={[
                styles.fieldLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              SESSION NOTES
            </Text>
            {isEditing ? (
              <PlatformKeyboardStickyView offset={{ closed: 0, opened: 12 }}>
                {notesEditorNode}
              </PlatformKeyboardStickyView>
            ) : (
              <Text
                style={[
                  styles.notesRead,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {current.notes}
              </Text>
            )}
          </View>
        )}

        {/* Borderless Exercise Breakdown Panels */}
        {current.exercises.map((ex, exIdx) => (
          <View
            key={ex.id}
            style={[
              styles.cardBox,
              {
                backgroundColor: tokens.color.bg.surface1,
                borderRadius: tokens.radius.card,
                boxShadow: tokens.shadow.surface,
              },
            ]}
          >
            <Text
              numberOfLines={2}
              style={[
                styles.exTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {ex.name}
            </Text>

            <View
              style={[
                styles.tableRow,
                styles.tableHeaderRow,
                { borderBottomColor: tokens.color.border.hairline },
              ]}
            >
              <Text
                style={[
                  styles.colSet,
                  styles.colHead,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                SET
              </Text>
              <Text
                style={[
                  styles.colLoad,
                  styles.colHead,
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
                  styles.colReps,
                  styles.colHead,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                REPS
              </Text>
              {hasAnyInfo && (
                <Text
                  style={[
                    styles.colInfo,
                    styles.colHead,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  INFO
                </Text>
              )}
            </View>

            {ex.sets.map((s, setIdx) => {
              const working = isWorkingSet(s);
              const setLabel =
                s.setType === 'warmup'
                  ? 'W'
                  : s.setType === 'drop'
                    ? 'D'
                    : s.setType === 'failure'
                      ? 'F'
                      : String(s.setNumber);
              const loadText = ex.bodyweight
                ? s.weightKg && s.weightKg > 0
                  ? `+${formatLoadNumber(s.weightKg, unit)}`
                  : 'BW'
                : formatLoadNumber(s.weightKg, unit);
              const infoParts: string[] = [];
              if (s.rir !== null && s.rir !== undefined) infoParts.push(`RIR ${s.rir}`);
              if (s.isPR && working) infoParts.push('PR');

              return (
                <View
                  key={s.id}
                  style={[
                    styles.tableRow,
                    setIdx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.colSet,
                      styles.monoVal,
                      {
                        color:
                          s.setType === 'warmup'
                            ? tokens.color.text.muted
                            : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {setLabel}
                  </Text>

                  {isEditing ? (
                    ex.bodyweight ? (
                      <Text
                        style={[
                          styles.colLoad,
                          styles.monoVal,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                            textAlign: 'center',
                          },
                        ]}
                      >
                        BW
                      </Text>
                    ) : (
                      <DetailInlineNumberInput
                        value={
                          s.weightKg !== null && s.weightKg > 0
                            ? String(kgToUnit(s.weightKg, unit))
                            : ''
                        }
                        accessibilityLabel={`Load in ${unit} for set ${s.setNumber}`}
                        inputMode="decimal"
                        textColor={tokens.color.text.primary}
                        textStyle={[
                          styles.monoVal,
                          {
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                        containerStyle={[
                          styles.colLoad,
                          styles.editCell,
                          {
                            backgroundColor: tokens.color.bg.well,
                            borderRadius: tokens.radius.xs,
                            boxShadow: tokens.shadow.well,
                          },
                        ]}
                        onCommit={(raw) => commitDraftSetField(exIdx, setIdx, 'weight', raw)}
                      />
                    )
                  ) : (
                    <Text
                      style={[
                        styles.colLoad,
                        styles.monoVal,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {loadText}
                    </Text>
                  )}

                  {isEditing ? (
                    <DetailInlineNumberInput
                      value={s.reps > 0 ? String(s.reps) : ''}
                      accessibilityLabel={`Reps for set ${s.setNumber}`}
                      inputMode="numeric"
                      textColor={tokens.color.text.primary}
                      textStyle={[
                        styles.monoVal,
                        {
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                      containerStyle={[
                        styles.colReps,
                        styles.editCell,
                        {
                          backgroundColor: tokens.color.bg.well,
                          borderRadius: tokens.radius.xs,
                          boxShadow: tokens.shadow.well,
                        },
                      ]}
                      onCommit={(raw) => commitDraftSetField(exIdx, setIdx, 'reps', raw)}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.colReps,
                        styles.monoVal,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {s.reps > 0 ? String(s.reps) : EMPTY_METRIC}
                    </Text>
                  )}

                  {hasAnyInfo && (
                    <Text
                      style={[
                        styles.colInfo,
                        styles.monoVal,
                        {
                          color: s.isPR
                            ? tokens.color.accent.ember
                            : tokens.color.text.secondary,
                          fontFamily: s.isPR
                            ? tokens.typography.family.monoBold
                            : tokens.typography.family.mono,
                          fontWeight: s.isPR
                            ? tokens.typography.weight.bold
                            : tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {infoParts.length > 0 ? infoParts.join(' · ') : EMPTY_METRIC}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        ))}

        {/* Repeat & Isolated Destructive Delete */}
        {!isEditing && (
          <View style={styles.actionsSection}>
            <Button
              label="Repeat workout"
              tier="primary"
              fullWidth
              onPress={() => void handleRepeat()}
            />

            <View style={[styles.dangerZone, { borderTopColor: tokens.color.border.hairline }]}>
              <Button
                label="Delete workout"
                tier="destructive"
                fullWidth
                onPress={() => setDeleteConfirmVisible(true)}
              />
            </View>
          </View>
        )}
      </ScrollView>

      <SheetScaffold
        visible={deleteConfirmVisible}
        title="Delete workout?"
        subtitle={`${current.name} · ${formatDateShort(current.dateKey)}`}
        onClose={() => setDeleteConfirmVisible(false)}
        footer={
          <View style={styles.sheetFooter}>
            <Button
              label="Delete permanently"
              tier="destructive"
              fullWidth
              onPress={() => void handleConfirmDelete()}
            />
            <Button
              label="Keep workout"
              tier="secondary"
              fullWidth
              onPress={() => setDeleteConfirmVisible(false)}
            />
          </View>
        }
      >
        <Text
          style={[
            styles.notesRead,
            {
              color: tokens.color.text.secondary,
              fontFamily: tokens.typography.family.body,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          Removing this session updates your monthly totals, weekly muscle counts, and exercise history permanently.
        </Text>
      </SheetScaffold>

      <SharePosterSheet
        visible={shareVisible}
        workout={current}
        onClose={() => setShareVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: {
    fontSize: 15,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    gap: 14,
  },
  heroBlock: {
    gap: 6,
  },
  title: {
    letterSpacing: -0.4,
  },
  titleInput: {
    fontSize: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dateLine: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  editMetaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editMetaField: {
    flex: 1,
    gap: 4,
  },
  fieldLabel: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  metaInput: {
    minHeight: 46,
    paddingHorizontal: 12,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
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
    gap: 4,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  summaryLabel: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  summaryValue: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  cardBox: {
    padding: 16,
    gap: 8,
  },
  notesInput: {
    minHeight: 72,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  notesRead: {
    fontSize: 14,
    lineHeight: 20,
  },
  exTitle: {
    fontSize: 16,
    lineHeight: 22,
  },
  tableHeaderRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 6,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    gap: 8,
  },
  colHead: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  colSet: {
    width: 34,
  },
  colLoad: {
    flex: 1,
  },
  colReps: {
    width: 64,
    textAlign: 'center',
  },
  colInfo: {
    width: 78,
    textAlign: 'right',
  },
  editCell: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  monoVal: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  actionsSection: {
    gap: 18,
    paddingTop: 4,
  },
  dangerZone: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 18,
  },
  sheetFooter: {
    gap: 8,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
});
