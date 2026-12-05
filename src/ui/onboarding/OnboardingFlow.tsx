import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { createFullBody3DayProgram } from '../../domain/program';
import type { WeightUnit } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../primitives/Button';
import { SegmentedControl } from '../primitives/SegmentedControl';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface OnboardingFlowProps {
  readonly visible: boolean;
  readonly onStartFirstWorkout: () => void;
  readonly onFinishLater: () => void;
}

type OnboardingStep = 'identity' | 'split';

/**
 * Concise Strength-Only First-Run Onboarding (Stage 6 M6.4):
 * - Step 1: Lifter name + Weight unit (`kg` / `lb`).
 * - Step 2: 3-Day Full Body Split preview -> Start first workout or Enter app.
 * - Strictly offline, zero nutrition/calorie questions, zero gamification.
 */
export function OnboardingFlow({
  visible,
  onStartFirstWorkout,
  onFinishLater,
}: OnboardingFlowProps): React.JSX.Element {
  const tokens = useTheme();
  const profile = useActiveSessionStore((s) => s.profile);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);

  const [step, setStep] = useState<OnboardingStep>('identity');
  const [name, setName] = useState(profile?.name === 'Lifter' ? '' : profile?.name ?? '');
  const [unit, setUnit] = useState<WeightUnit>(profile?.unit ?? 'kg');

  const previewProgram = profile?.program ?? createFullBody3DayProgram(null);

  const handleComplete = async (launchWorkout: boolean): Promise<void> => {
    haptics.workoutSaved();
    await updateProfile({
      name: name.trim() || 'Lifter',
      unit,
      hasCompletedSetup: true,
    });
    if (launchWorkout) {
      onStartFirstWorkout();
    } else {
      onFinishLater();
    }
  };

  return (
    <SheetScaffold
      visible={visible}
      title={step === 'identity' ? 'Welcome to HAKI' : 'Your training split'}
      subtitle={
        step === 'identity'
          ? 'Offline strength instrument · no cloud account'
          : previewProgram.name
      }
      persistentBackdrop
      onClose={() => void handleComplete(false)}
      footer={
        step === 'identity' ? (
          <Button
            label="Continue"
            tier="primary"
            fullWidth
            onPress={() => {
              haptics.lightTick();
              setStep('split');
            }}
          />
        ) : (
          <View style={styles.footerStack}>
            <Button
              label="Start first workout"
              tier="primary"
              fullWidth
              onPress={() => void handleComplete(true)}
            />
            <Button
              label="Explore Today first"
              tier="secondary"
              fullWidth
              onPress={() => void handleComplete(false)}
            />
          </View>
        )
      }
    >
      {step === 'identity' ? (
        <View style={styles.stack}>
          <Text style={[styles.copy, { color: tokens.color.text.secondary }]}>
            Log exact loads, rest intervals, and progression offline on your phone.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
              Your name
            </Text>
            <TextInput
              accessibilityLabel="Your name"
              placeholder="Lifter"
              placeholderTextColor={tokens.color.text.muted}
              value={name}
              onChangeText={setName}
              style={[
                styles.input,
                {
                  color: tokens.color.text.primary,
                  backgroundColor: tokens.color.bg.well,
                  borderColor: tokens.color.border.strong,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
              Preferred weight unit
            </Text>
            <SegmentedControl<WeightUnit>
              value={unit}
              onChange={setUnit}
              options={[
                { value: 'kg', label: 'Kilograms (kg)' },
                { value: 'lb', label: 'Pounds (lb)' },
              ]}
            />
          </View>
        </View>
      ) : (
        <View style={styles.stack}>
          <Text style={[styles.copy, { color: tokens.color.text.secondary }]}>
            Ready out of the box with a balanced 3-day full-body split. You can customize any weekday or lift anytime.
          </Text>

          {previewProgram.days.map((day) => (
            <View
              key={day.id}
              style={[
                styles.dayCard,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.dayTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                {day.title}
              </Text>
              <Text
                style={[
                  styles.dayMeta,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {`${day.lifts.length} compound & accessory lifts`}
              </Text>
            </View>
          ))}
        </View>
      )}
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  footerStack: {
    gap: 8,
  },
  copy: {
    fontSize: 14,
    lineHeight: 20,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  dayCard: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  dayTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  dayMeta: {
    fontSize: 12,
  },
});
