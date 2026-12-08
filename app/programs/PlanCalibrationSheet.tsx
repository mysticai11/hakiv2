import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { EarnedVfxBurst, EditorialSheet, TactileButton } from '../../src/kit';
import { spring } from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useTheme } from '../../src/theme';

export interface PlanCalibrationSheetProps {
  readonly visible: boolean;
  readonly planName: string;
  readonly trainingDays: number;
  readonly totalWeeklySets: number;
  readonly pushPullRatio: number | null;
  readonly activeBalancedCount: number;
  readonly activeTotalCount: number;
  readonly skippedMusclesCount: number;
  readonly onDismiss: () => void;
}

const CALIBRATION_STAGES: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'Analyzing weekly volume balance…',
  2: 'Checking recovery spacing across sessions…',
  3: 'Targets calibrated and active.',
};

/**
 * Calibrating Your Plan Ceremony (`AGENTS.md` §6, `haki-motion-craft` §7):
 * - Runs a ~1.8s 3-stage spring-stepped validation reveal ending with Tier-3 Skia `<Atlas>` lock burst.
 * - Immediately settles with zero delay under `useReducedMotion()`.
 */
export function PlanCalibrationSheet({
  visible,
  planName,
  trainingDays,
  totalWeeklySets,
  pushPullRatio,
  activeBalancedCount,
  activeTotalCount,
  skippedMusclesCount,
  onDismiss,
}: PlanCalibrationSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, motion, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());

  const [stage, setStage] = useState<1 | 2 | 3>(1);
  const [vfxTrigger, setVfxTrigger] = useState(0);
  const progress = useSharedValue(0);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const ringCircumference = 2 * Math.PI * 38;

  useEffect(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
    if (!visible) return undefined;

    if (reducedMotion) {
      setStage(3);
      progress.value = 1;
      return undefined;
    }

    setStage(1);
    progress.value = 0.14;
    progress.value = withSpring(0.42, spring.progress);

    const t1 = setTimeout(() => {
      setStage(2);
      progress.value = withSpring(0.74, spring.progress);
      haptics.lightTick();
    }, motion.durationMs.normal * 2);

    const t2 = setTimeout(() => {
      setStage(3);
      progress.value = withSpring(1, spring.progress);
      setVfxTrigger((c) => c + 1);
      haptics.prPulse();
    }, motion.durationMs.wipe * 3);

    timersRef.current.push(t1, t2);
    return () => {
      for (const t of timersRef.current) clearTimeout(t);
      timersRef.current = [];
    };
  }, [visible, reducedMotion, motion.durationMs.normal, motion.durationMs.wipe, progress]);

  const ringSpinStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + progress.value * 0.45,
    transform: [{ rotate: `${-90 + progress.value * 360}deg` }],
  }));

  const ratioDisplay =
    pushPullRatio === null ? 'Balanced' : `${Math.round(pushPullRatio * 100) / 100} : 1`;

  return (
    <EditorialSheet
      sheetId="plan-calibration-sheet"
      visible={visible}
      onDismiss={onDismiss}
      detents={['auto', 0.72]}
      testID="plan-calibration-sheet"
    >
      <View style={{ gap: spacing.md }}>
        <View style={styles.ringSection}>
          <View style={styles.ringWrap}>
            <Animated.View style={ringSpinStyle}>
              <Svg width={92} height={92} viewBox="0 0 92 92">
                <Circle
                  cx="46"
                  cy="46"
                  r="38"
                  stroke={palette.wellBorder}
                  strokeWidth="4"
                  fill="none"
                />
                <Circle
                  cx="46"
                  cy="46"
                  r="38"
                  stroke={stage === 3 ? palette.sage : palette.accent}
                  strokeWidth="4"
                  strokeDasharray={stage === 3 ? [ringCircumference, 0] : [ringCircumference * 0.7, ringCircumference]}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
            </Animated.View>
            <View style={styles.burstOverlay} pointerEvents="none">
              <EarnedVfxBurst
                tier={3}
                triggerCount={vfxTrigger}
                size={88}
                testID="calibration-vfx-burst"
              />
            </View>
          </View>

          <View style={{ alignItems: 'center', gap: 4 }}>
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              PLAN CALIBRATION
            </Text>
            <Text
              testID="calibration-plan-title"
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.sheetTitle.fontSize,
                textAlign: 'center',
              }}
            >
              {planName}
            </Text>
            <Text
              testID="calibration-stage-label"
              style={{
                color: stage === 3 ? palette.sage : palette.inkSecondary,
                fontFamily: fonts.sansMedium,
                fontSize: typeScale.meta.fontSize,
                textAlign: 'center',
              }}
            >
              {CALIBRATION_STAGES[stage]}
            </Text>
          </View>
        </View>

        <View style={[styles.metricsGrid, { gap: spacing.xs }]}>
          <View
            style={[
              styles.metricBox,
              elevation.surface,
              { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, padding: spacing.sm },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              DAYS / WEEK
            </Text>
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
              {trainingDays}
            </Text>
          </View>
          <View
            style={[
              styles.metricBox,
              elevation.surface,
              { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, padding: spacing.sm },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              PLANNED SETS
            </Text>
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
              {Math.round(totalWeeklySets)}
            </Text>
          </View>
          <View
            style={[
              styles.metricBox,
              elevation.surface,
              { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, padding: spacing.sm },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              PUSH : PULL
            </Text>
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
              {ratioDisplay}
            </Text>
          </View>
          <View
            style={[
              styles.metricBox,
              elevation.surface,
              { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, padding: spacing.sm },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              ACTIVE BALANCE
            </Text>
            <Text style={[styles.tabnum, { color: palette.sage, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
              {`${activeBalancedCount} / ${activeTotalCount}`}
            </Text>
          </View>
        </View>

        {skippedMusclesCount > 0 ? (
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              textAlign: 'center',
            }}
          >
            {`${skippedMusclesCount} muscle group${skippedMusclesCount === 1 ? '' : 's'} intentionally excluded without deficit warnings.`}
          </Text>
        ) : null}

        <TactileButton
          testID="calibration-done-btn"
          label={stage === 3 ? 'Done' : 'Lock Plan'}
          variant="primary"
          onPress={() => {
            haptics.confirm();
            onDismiss();
          }}
        />
      </View>
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  ringSection: {
    alignItems: 'center',
    gap: 10,
  },
  ringWrap: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burstOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  metricBox: {
    width: '48%',
    borderWidth: 1,
    gap: 2,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
