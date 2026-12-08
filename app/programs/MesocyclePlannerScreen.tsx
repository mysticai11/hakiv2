import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { programStudio } from '../../src/domain';
import { formatDateShort } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import {
  EditorialSurface,
  EditorialToggleRow,
  ScreenHeader,
  SlidingTrackSelector,
  TactileButton,
  useBottomOverlayHeight,
  useToast,
} from '../../src/kit';
import {
  AnimatedProgressBar,
  LIST_LAYOUT_SPRING,
  StaggerSection,
  spring,
  useScrollDepth,
} from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface MesocyclePlannerScreenProps {
  readonly onBack: () => void;
}

/**
 * Multi-Week Training Block Planner (`programStudio`):
 * - Plan 4 / 6 / 8 accumulation weeks with optional deload week & automatic target escalation.
 * - Spring structural reflow on week-list changes and block additions/deletions, plus animated progress bars.
 */
export function MesocyclePlannerScreen({ onBack }: MesocyclePlannerScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const bottomOverlayPadding = useBottomOverlayHeight();
  const scrollDepth = useScrollDepth({ baseSpotX: 0.36, baseSpotY: 0.3 });
  const { showToast } = useToast();

  const profile = useActiveSessionStore((s) => s.profile);
  const mesocycles = useV3EnginesStore((s) => s.mesocycles);
  const saveMesocycle = useV3EnginesStore((s) => s.saveMesocycle);
  const deleteMesocycle = useV3EnginesStore((s) => s.deleteMesocycle);

  const [weeksStr, setWeeksStr] = useState<'4' | '6' | '8'>('6');
  const [includeDeload, setIncludeDeload] = useState(true);
  const [saving, setSaving] = useState(false);
  const todayKey = getLocalDateKey(Date.now());

  const previewBlock = useMemo(
    () =>
      programStudio.planMesocycle({
        id: 'preview',
        name: `${profile?.program?.name ?? 'Strength'} Block (${weeksStr}w)`,
        startDateKey: todayKey,
        accumulationWeeks: Number.parseInt(weeksStr, 10),
        includeDeload,
        programId: profile?.activeProgramId ?? null,
      }),
    [profile?.program?.name, profile?.activeProgramId, weeksStr, includeDeload, todayKey]
  );

  const handleCreateBlock = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const id = `meso_${Date.now()}`;
      const built = programStudio.planMesocycle({
        id,
        name: `${profile?.program?.name ?? 'Training'} Block (${weeksStr}w)`,
        startDateKey: todayKey,
        accumulationWeeks: Number.parseInt(weeksStr, 10),
        includeDeload,
        programId: profile?.activeProgramId ?? null,
      });
      await saveMesocycle(built);
      haptics.confirm();
      showToast({
        message: `${built.name} started`,
        tone: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorialSurface>
      <ScrollView
        onScroll={scrollDepth.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <StaggerSection index={0}>
          <ScreenHeader
            title="Training Blocks"
            subtitle="Build progressive multi-week training cycles with automatic recovery weeks."
            backLabel="Programs"
            backTestID="meso-back-btn"
            onBack={onBack}
            scrollDividerStyle={scrollDepth.headerDividerStyle}
          />
        </StaggerSection>

        <StaggerSection
          index={1}
          layoutSpring
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.bevelTop,
              borderRadius: radii.lg,
              padding: spacing.md,
              gap: spacing.md,
            },
          ]}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            BUILD LENGTH
          </Text>
          <SlidingTrackSelector
            testID="meso-weeks-track"
            selectedValue={weeksStr}
            onChange={(val) => setWeeksStr(val as '4' | '6' | '8')}
            options={[
              { value: '4', label: '4 Weeks', testID: 'meso-weeks-4' },
              { value: '6', label: '6 Weeks', testID: 'meso-weeks-6' },
              { value: '8', label: '8 Weeks', testID: 'meso-weeks-8' },
            ]}
          />

          <EditorialToggleRow
            testID="meso-deload-toggle"
            title="Finish with a recovery week"
            subtitle="Reduces sets and load slightly on the final week so fatigue clears cleanly."
            accessibilityLabel="Finish with a recovery week"
            value={includeDeload}
            onValueChange={setIncludeDeload}
          />

          <Animated.View
            layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}
            style={[
              styles.previewWell,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.sm,
                gap: 6,
              },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              {`SCHEDULE PREVIEW (${previewBlock.weeks.length} TOTAL WEEKS)`}
            </Text>
            {previewBlock.weeks.map((wk) => (
              <Animated.View
                key={`${weeksStr}-${wk.index}-${wk.kind}`}
                entering={
                  reducedMotion
                    ? undefined
                    : FadeInDown.springify()
                        .damping(spring.cardExpand.damping)
                        .stiffness(spring.cardExpand.stiffness)
                        .mass(spring.cardExpand.mass)
                }
                layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}
                style={styles.weekPreviewRow}
              >
                <Text style={{ color: wk.kind === 'deload' ? palette.sage : palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                  {wk.label}
                </Text>
                <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }]}>
                  {`${wk.targetRir} reps left in tank   ${formatDateShort(wk.startDateKey)}`}
                </Text>
              </Animated.View>
            ))}
          </Animated.View>

          <TactileButton
            testID="meso-start-btn"
            label="Start Training Block"
            variant="primary"
            loading={saving}
            onPress={() => void handleCreateBlock()}
          />
        </StaggerSection>

        <StaggerSection index={2}>
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            SAVED BLOCKS
          </Text>
        </StaggerSection>

        {mesocycles.length === 0 ? (
          <StaggerSection index={3}>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
              No saved training blocks yet. Start one above when ready.
            </Text>
          </StaggerSection>
        ) : (
          mesocycles.map((m, idx) => {
            const progress = programStudio.getMesocycleProgress(m, todayKey);
            return (
              <StaggerSection
                key={m.id}
                index={idx + 3}
                layoutSpring
                testID={`meso-card-${m.id}`}
                style={[
                  styles.card,
                  elevation.surface,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.hairline,
                    borderTopColor: palette.bevelTop,
                    borderRadius: radii.lg,
                    padding: spacing.md,
                    gap: spacing.xs,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                  {m.name}
                </Text>
                <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMeta.fontSize }]}>
                  {`${progress.status.toUpperCase()}   ${progress.percent}% complete   ${formatDateShort(m.startDateKey)} – ${formatDateShort(m.endDateKey)}`}
                </Text>
                <AnimatedProgressBar
                  progress={Math.max(0, Math.min(1, progress.percent / 100))}
                  tone="sage"
                  height={6}
                />
                <View style={{ marginTop: spacing.xxs }}>
                  <TactileButton
                    testID={`meso-delete-${m.id}`}
                    label="Remove Block"
                    variant="secondary"
                    onPress={() => {
                      void deleteMesocycle(m.id);
                      showToast({ message: `Removed ${m.name}`, tone: 'neutral' });
                    }}
                  />
                </View>
              </StaggerSection>
            );
          })
        )}
      </ScrollView>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  previewWell: {
    borderWidth: 1,
  },
  weekPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
