import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { computeBodyWeightProgress } from '../../src/domain/analytics';
import { stepBodyweightInDisplayUnit } from '../../src/domain/core/load';
import { formatBodyweight, formatBodyweightNumber, formatLoadDelta, unitToKg } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import { EditorialSheet, TactileButton } from '../../src/kit';
import { Press, press, useHoldRepeat } from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface WeighInSheetProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly onOpenBodyTrend?: () => void;
}

/**
 * Rapid 1-hand Weigh-In `EditorialSheet` (`AGENTS.md` §6):
 * Uses crisp tap-to-type readout + `>= 48 dp` `0.1 kg` / `0.2 lb` steppers (NO Vernier dial)
 * alongside live 7-day trend delta.
 */
export function WeighInSheet({
  visible,
  onDismiss,
  onOpenBodyTrend,
}: WeighInSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const logWeightEntry = useActiveSessionStore((s) => s.logWeightEntry);

  const weights = useMemo(() => profile?.weights ?? [], [profile?.weights]);
  const latestWeightKg = weights[0]?.weightKg ?? 72.0;

  const [draftKg, setDraftKg] = useState(latestWeightKg);
  const [editingText, setEditingText] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (visible) {
      setDraftKg(weights[0]?.weightKg ?? 72.0);
      setEditingText(null);
      setNote('');
      setConfirmDiscard(false);
    }
  }, [visible, weights]);

  const progress = useMemo(
    () => computeBodyWeightProgress(weights, profile?.weightGoal ?? null),
    [weights, profile?.weightGoal]
  );

  const displayValue = formatBodyweightNumber(draftKg, unit);
  const isDirty = Math.abs(draftKg - latestWeightKg) >= 0.05 || note.trim().length > 0;

  const handleRequestDismiss = () => {
    if (isDirty && !confirmDiscard) {
      haptics.warning();
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onDismiss();
  };

  const handleStep = React.useCallback(
    (dir: -1 | 1) => {
      setEditingText(null);
      setConfirmDiscard(false);
      haptics.clockTick();
      setDraftKg((prev) => stepBodyweightInDisplayUnit({ currentKg: prev, direction: dir, unit }).nextKg);
    },
    [unit]
  );

  const minusHold = useHoldRepeat(() => handleStep(-1));
  const plusHold = useHoldRepeat(() => handleStep(1));

  const commitDraftText = (raw: string) => {
    setEditingText(null);
    const parsed = Number.parseFloat(raw.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 20 && parsed < 700) {
      setDraftKg(unitToKg(parsed, unit));
      setConfirmDiscard(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await logWeightEntry({
        weightKg: Math.round(draftKg * 1000) / 1000,
        dateKey: getLocalDateKey(Date.now()),
        note: note.trim() || undefined,
      });
      setConfirmDiscard(false);
      haptics.confirm();
      onDismiss();
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorialSheet
      sheetId="weigh-in-sheet"
      visible={visible}
      onDismiss={handleRequestDismiss}
      detents={['auto', 0.62]}
      testID="weigh-in-sheet"
    >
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
            Log body weight
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            {progress.weeklyDeltaKg !== null
              ? `7-day trend: ${formatLoadDelta(progress.weeklyDeltaKg, unit)}   Last: ${formatBodyweight(latestWeightKg, unit)}`
              : `Tap number to type or adjust by ${unit === 'lb' ? '0.2 lb' : '0.1 kg'}`}
          </Text>
        </View>

        <View
          style={[
            styles.stepperWell,
            elevation.raised,
            {
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.hairlineStrong,
              borderTopColor: palette.bevelTop,
              borderRadius: radii.lg,
              padding: spacing.sm,
              gap: spacing.sm,
            },
          ]}
        >
          <Press
            testID="weigh-in-minus"
            depth={press.button}
            haptics={false}
            accessibilityRole="button"
            accessibilityLabel="Decrease body weight"
            onPressIn={minusHold.start}
            onPressOut={minusHold.stop}
            style={[
              styles.stepperBtn,
              {
                minWidth: targets.stepper,
                minHeight: targets.stepper,
                borderRadius: radii.md,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
              },
            ]}
          >
            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: 22 }}>−</Text>
          </Press>
          <View style={styles.readoutCenter}>
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              {unit.toUpperCase()}
            </Text>
            <TextInput
              testID="weigh-in-input"
              accessibilityLabel={`Body weight in ${unit}`}
              accessibilityHint="Tap to type body weight directly"
              keyboardType="decimal-pad"
              returnKeyType="done"
              value={editingText ?? displayValue}
              onFocus={() => setEditingText(displayValue)}
              onChangeText={setEditingText}
              onBlur={() => {
                if (editingText !== null) commitDraftText(editingText);
              }}
              onSubmitEditing={() => {
                if (editingText !== null) commitDraftText(editingText);
              }}
              style={[
                styles.heroInput,
                {
                  color: palette.inkPrimary,
                  fontFamily: fonts.displayMedium,
                  fontSize: typeScale.numericHero.fontSize,
                },
              ]}
            />
          </View>
          <Press
            testID="weigh-in-plus"
            depth={press.button}
            haptics={false}
            accessibilityRole="button"
            accessibilityLabel="Increase body weight"
            onPressIn={plusHold.start}
            onPressOut={plusHold.stop}
            style={[
              styles.stepperBtn,
              {
                minWidth: targets.stepper,
                minHeight: targets.stepper,
                borderRadius: radii.md,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
              },
            ]}
          >
            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: 22 }}>+</Text>
          </Press>
        </View>

        <TextInput
          testID="weigh-in-note-input"
          accessibilityLabel="Body weight weigh-in note"
          accessibilityHint="Optional context such as morning fasted"
          placeholder="Optional note (e.g. Morning fasted)"
          placeholderTextColor={palette.inkTertiary}
          value={note}
          onChangeText={setNote}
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
              paddingVertical: spacing.sm,
            },
          ]}
        />

        {confirmDiscard ? (
          <View
            testID="weigh-in-discard-banner"
            style={[
              styles.actionsRow,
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
              Discard unsaved weigh-in?
            </Text>
            <TactileButton
              testID="weigh-in-keep-btn"
              label="Keep"
              variant="secondary"
              onPress={() => setConfirmDiscard(false)}
            />
            <TactileButton
              testID="weigh-in-discard-btn"
              label="Discard"
              variant="danger"
              onPress={() => {
                setConfirmDiscard(false);
                onDismiss();
              }}
            />
          </View>
        ) : null}

        <View style={[styles.actionsRow, { gap: spacing.sm }]}>
          <TactileButton
            testID="weigh-in-save-btn"
            label={saving ? 'Saving…' : 'Save Weigh-In'}
            variant="primary"
            style={styles.flexCol}
            disabled={saving}
            onPress={() => void handleSave()}
          />
          {onOpenBodyTrend ? (
            <TactileButton
              testID="weigh-in-trend-btn"
              label="Full Trend"
              variant="secondary"
              onPress={() => {
                onDismiss();
                onOpenBodyTrend();
              }}
            />
          ) : null}
        </View>
      </View>
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  stepperWell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  stepperBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readoutCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInput: {
    minWidth: 96,
    textAlign: 'center',
    paddingVertical: 0,
    fontVariant: ['tabular-nums'],
  },
  noteInput: {
    borderWidth: 1,
    minHeight: 48,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexCol: {
    flex: 1,
  },
});
