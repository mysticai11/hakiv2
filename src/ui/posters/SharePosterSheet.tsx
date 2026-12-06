import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Path as SvgPath } from 'react-native-svg';
import { getWorkingSetsCount } from '../../domain/analytics';
import { formatDateShort } from '../../domain/formatters';
import {
  buildWorkoutPosterModel,
  type PosterAspect,
} from '../../domain/posters';
import type { ThemeMode, WorkoutRecord } from '../../domain/types';
import {
  ANATOMY_SILHOUETTE_PATHS,
  ANATOMY_VIEWBOX_HEIGHT,
  ANATOMY_VIEWBOX_WIDTH,
  BACK_ANATOMY_REGIONS,
  buildAnatomy14Telemetry,
  FRONT_ANATOMY_REGIONS,
  getAnatomyHeatColor,
  type AnatomySide,
} from '../../graphics/anatomy/anatomyVectors';
import { renderAndExportWorkoutPoster } from '../../graphics/posters/skiaPosterRenderer';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import { getThemeTokens } from '../../theme/tokens';
import { CameraIcon, ShareIcon, XIcon } from '../icons/HakiIcons';
import { SegmentedControl } from '../primitives/SegmentedControl';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface SharePosterContentProps {
  readonly workout: WorkoutRecord;
  readonly onDone?: () => void;
}

function MiniPosterAnatomy({
  side,
  telemetry,
  posterTokens,
  strokeColor,
  fillBg,
  height,
}: {
  readonly side: AnatomySide;
  readonly telemetry: ReturnType<typeof buildAnatomy14Telemetry>;
  readonly posterTokens: ReturnType<typeof getThemeTokens>;
  readonly strokeColor: string;
  readonly fillBg: string | null;
  readonly height: number;
}): React.JSX.Element {
  const width = Math.round((ANATOMY_VIEWBOX_WIDTH / ANATOMY_VIEWBOX_HEIGHT) * height);
  const regions = side === 'front' ? FRONT_ANATOMY_REGIONS : BACK_ANATOMY_REGIONS;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${ANATOMY_VIEWBOX_WIDTH} ${ANATOMY_VIEWBOX_HEIGHT}`}
    >
      {ANATOMY_SILHOUETTE_PATHS[side].map((silD, sIdx) => (
        <SvgPath
          key={`sil_${sIdx}`}
          d={silD}
          fill={fillBg ?? 'none'}
          stroke={strokeColor}
          strokeWidth={2.5}
        />
      ))}
      {regions.map((r) => {
        const level = telemetry[r.id].heatLevel;
        const fill = getAnatomyHeatColor(level, posterTokens);
        const opacity = !fillBg && level === 0 ? 0.25 : 1;
        return r.paths.map((d, idx) => (
          <SvgPath key={`${r.id}_${idx}`} d={d} fill={fill} opacity={opacity} />
        ));
      })}
    </Svg>
  );
}

const HEAT_LEVELS: readonly (0 | 1 | 2 | 3 | 4)[] = [0, 1, 2, 3, 4];
const COMPACT_HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 } as const;

interface SharePosterController {
  readonly aspect: PosterAspect;
  readonly setAspect: (next: PosterAspect) => void;
  readonly posterTheme: ThemeMode;
  readonly setPosterTheme: (next: ThemeMode) => void;
  readonly photoUri: string | null;
  readonly setPhotoUri: (uri: string | null) => void;
  readonly exporting: boolean;
  readonly toastMsg: string | null;
  readonly model: ReturnType<typeof buildWorkoutPosterModel>;
  readonly telemetry: ReturnType<typeof buildAnatomy14Telemetry>;
  readonly handlePickPhoto: () => Promise<void>;
  readonly handleExport: (action: 'save' | 'share') => Promise<void>;
}

function useSharePosterController(workout: WorkoutRecord): SharePosterController {
  const unit = usePreferencesStore((s) => s.unit);
  const appTheme = usePreferencesStore((s) => s.theme);
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const customExercises = useActiveSessionStore((s) => s.profile?.customExercises ?? []);

  const [aspect, setAspect] = useState<PosterAspect>('4:5');
  const [posterTheme, setPosterTheme] = useState<ThemeMode>(appTheme);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const model = useMemo(
    () =>
      buildWorkoutPosterModel({
        workout,
        unit,
        aspect,
        frameMode: 'full',
        hasBackgroundPhoto: Boolean(photoUri),
        customExercises,
        barWeightKg,
        availablePlatesKg,
      }),
    [workout, unit, aspect, photoUri, customExercises, barWeightKg, availablePlatesKg]
  );

  const telemetry = useMemo(
    () => buildAnatomy14Telemetry({ muscleSets: model.muscleSets, targets: null }),
    [model.muscleSets]
  );

  const handlePickPhoto = async (): Promise<void> => {
    haptics.lightTick();
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setPhotoUri(res.assets[0].uri);
        setAspect('9:16');
      }
    } catch {
      setToastMsg('Photo picker unavailable on this device.');
    }
  };

  const handleExport = async (action: 'save' | 'share'): Promise<void> => {
    if (exporting) return;
    setExporting(true);
    setToastMsg(null);
    try {
      const res = await renderAndExportWorkoutPoster({
        model,
        themeMode: posterTheme,
        photoUri,
        action,
      });
      if (res.status === 'written') {
        haptics.workoutSaved();
      } else {
        haptics.destructiveConfirm();
      }
      setToastMsg(
        res.fallbackMessage ??
          (res.status === 'written'
            ? action === 'save'
              ? 'Saved to Gallery.'
              : 'Share sheet opened.'
            : 'Unable to export poster.')
      );
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to export poster.');
    } finally {
      setExporting(false);
    }
  };

  return {
    aspect,
    setAspect,
    posterTheme,
    setPosterTheme,
    photoUri,
    setPhotoUri,
    exporting,
    toastMsg,
    model,
    telemetry,
    handlePickPhoto,
    handleExport,
  };
}

function SharePosterActionRow({
  exporting,
  onShare,
  onSave,
  onDone,
}: {
  readonly exporting: boolean;
  readonly onShare: () => void;
  readonly onSave: () => void;
  readonly onDone?: () => void;
}): React.JSX.Element {
  const tokens = useTheme();
  return (
    <View style={styles.actionRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Share workout poster"
        disabled={exporting}
        onPress={onShare}
        style={({ pressed }) => [
          styles.sharePrimaryBtn,
          {
            backgroundColor: exporting
              ? tokens.color.bg.surface2
              : pressed
                ? tokens.color.bg.surface2
                : tokens.color.control.primaryBg,
            borderRadius: tokens.radius.md,
          },
        ]}
      >
        <ShareIcon
          size={16}
          color={exporting ? tokens.color.text.muted : tokens.color.control.primaryInk}
        />
        <Text
          style={[
            styles.sharePrimaryText,
            {
              color: exporting ? tokens.color.text.muted : tokens.color.control.primaryInk,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          {exporting ? 'Rendering…' : 'Share'}
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Save workout poster to gallery"
        disabled={exporting}
        onPress={onSave}
        style={({ pressed }) => [
          styles.saveSecondaryBtn,
          {
            backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
            borderRadius: tokens.radius.md,
            borderColor: tokens.color.border.hairline,
          },
        ]}
      >
        <Text
          style={[
            styles.saveSecondaryText,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.semibold,
            },
          ]}
        >
          Save
        </Text>
      </Pressable>

      {onDone && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Finish and return to Today"
          onPress={() => {
            haptics.lightTick();
            onDone();
          }}
          style={({ pressed }) => [
            styles.doneSecondaryBtn,
            {
              backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
              borderRadius: tokens.radius.md,
              borderColor: tokens.color.border.hairline,
            },
          ]}
        >
          <Text
            style={[
              styles.saveSecondaryText,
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
      )}
    </View>
  );
}

/**
 * HAKI 2026 Flagship Share Poster Studio:
 * - Live preview matching the exact 1080×1350 (4:5 Editorial Spec Sheet) and
 *   1080×1920 (9:16 Dark/Light Selfie Story) Skia renderers 1:1.
 * - Defaults `posterTheme` to the active app theme and supports Dark | Light on BOTH formats.
 */
function SharePosterBody({
  controller,
  renderInlineActions,
  onDone,
}: {
  readonly controller: SharePosterController;
  readonly renderInlineActions: boolean;
  readonly onDone?: () => void;
}): React.JSX.Element {
  const tokens = useTheme();
  const {
    aspect,
    setAspect,
    posterTheme,
    setPosterTheme,
    photoUri,
    setPhotoUri,
    exporting,
    toastMsg,
    model,
    telemetry,
    handlePickPhoto,
    handleExport,
  } = controller;

  const previewTokens = useMemo(() => getThemeTokens(posterTheme), [posterTheme]);
  const selfieTokens = previewTokens.color.posterSelfie;
  const isLightSelfie = posterTheme === 'light';
  const isSelfiePreview = aspect === '9:16';
  const aspectSwipeGesture = useMemo(() => {
    const setAspectFromSwipe = (translationX: number): void => {
      const next: PosterAspect = translationX < 0 ? '9:16' : '4:5';
      if (next !== aspect) {
        haptics.clockTick();
        setAspect(next);
      }
    };
    return Gesture.Pan()
      .activeOffsetX([-20, 20])
      .failOffsetY([-12, 12])
      .onEnd((event) => {
        if (Math.abs(event.translationX) >= 56) {
          scheduleOnRN(setAspectFromSwipe, event.translationX);
        }
      });
  }, [aspect, setAspect]);

  return (
    <View style={styles.root}>
      {/* Live Editorial Preview Stage (Swipe left/right to switch 4:5 <-> 9:16) */}
      <GestureDetector gesture={aspectSwipeGesture}>
        <View
          style={[
            styles.previewStage,
            {
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.md,
              borderColor: tokens.color.border.hairline,
            },
          ]}
        >
          {isSelfiePreview ? (
            /* 9:16 Flagship Selfie Story Preview (Supports BOTH Dark & Light over Photos) */
            <View
              key={`selfie-${posterTheme}`}
              style={[
                styles.storyPreviewFrame,
                {
                  backgroundColor: previewTokens.color.bg.poster,
                  borderRadius: tokens.radius.sm,
                  borderColor: previewTokens.color.border.hairline,
                },
              ]}
            >
              {photoUri && (
                <Image
                  source={{ uri: photoUri }}
                  resizeMode="cover"
                  style={[StyleSheet.absoluteFill, styles.storyPhotoLayer]}
                />
              )}

              {/* Top Scrim (Dark only) */}
              {!isLightSelfie && (
                <View
                  pointerEvents="none"
                  style={[
                    styles.storyTopScrim,
                    { backgroundColor: selfieTokens.topScrim },
                  ]}
                />
              )}

              {/* Bottom Atmospheric Scrim */}
              <View
                pointerEvents="none"
                style={[
                  styles.storyBottomScrim,
                  { backgroundColor: selfieTokens.bottomScrim },
                ]}
              />

              {/* Top Brand Badge */}
              <View
                style={[
                  styles.storyStampRow,
                  isLightSelfie && {
                    backgroundColor: selfieTokens.topBadgeBg,
                    borderColor: selfieTokens.topBadgeBorder,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderRadius: 999,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    alignSelf: 'flex-start',
                  },
                ]}
              >
                <View
                  style={[
                    styles.stampBar,
                    { backgroundColor: selfieTokens.accent },
                  ]}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.storyStampText,
                    {
                      color: selfieTokens.inkPrimary,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {`${model.brandTag} · ${model.dateLabel.toUpperCase()}`}
                </Text>
              </View>

              {/* Floating Editorial Bottom Card — natural content height, anchored cleanly to bottom */}
              <View
                style={[
                  styles.storyBottomOverlay,
                  {
                    backgroundColor: selfieTokens.cardBg,
                    borderColor: selfieTokens.cardBorder,
                  },
                ]}
              >
                <Text
                  numberOfLines={2}
                  ellipsizeMode="tail"
                  style={[
                    styles.storyTitle,
                    {
                      color: selfieTokens.inkPrimary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {model.title}
                </Text>

                {/* 3-Column Stat Strip */}
                <View style={styles.storyStatGrid}>
                  {model.stats.map((st, idx) => (
                    <View
                      key={st.label}
                      style={[
                        styles.storyStatCell,
                        idx > 0 && {
                          borderLeftWidth: StyleSheet.hairlineWidth,
                          borderLeftColor: selfieTokens.cardBorder,
                          paddingStart: 6,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.storyStatLbl,
                          {
                            color: selfieTokens.inkMuted,
                            fontFamily: tokens.typography.family.mono,
                            fontWeight: tokens.typography.weight.regular,
                          },
                        ]}
                      >
                        {st.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        style={[
                          styles.storyStatVal,
                          {
                            color: idx === 1 ? selfieTokens.accent : selfieTokens.inkPrimary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {st.value}
                      </Text>
                    </View>
                  ))}
                </View>

                {model.rows.length > 0 && (
                  <>
                    <View
                      style={[
                        styles.storyRule,
                        { backgroundColor: selfieTokens.cardBorder },
                      ]}
                    />

                    {/* Up to 7 Lifts — 1-3 use stacked 2-line rows; 4-7 use compact 1-line ledger rows */}
                    <View
                      style={[
                        styles.storyLiftStack,
                        model.rows.length > 3 && styles.storyLiftStackCompact,
                      ]}
                    >
                      {model.rows.slice(0, 7).map((r) =>
                        model.rows.length > 3 ? (
                          <View key={r.id} style={styles.storyLiftCompactRow}>
                            <Text
                              numberOfLines={1}
                              ellipsizeMode="tail"
                              style={[
                                styles.storyLiftCompactName,
                                {
                                  color: selfieTokens.inkPrimary,
                                  fontFamily: tokens.typography.family.heading,
                                  fontWeight: tokens.typography.weight.semibold,
                                },
                              ]}
                            >
                              {r.name}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.storyLiftCompactSummary,
                                {
                                  color: r.hasPR ? selfieTokens.accent : selfieTokens.inkMuted,
                                  fontFamily: tokens.typography.family.mono,
                                  fontWeight: tokens.typography.weight.regular,
                                },
                              ]}
                            >
                              {r.setsRepsSummary}
                            </Text>
                          </View>
                        ) : (
                          <View key={r.id} style={styles.storyLiftItem}>
                            <Text
                              numberOfLines={1}
                              ellipsizeMode="tail"
                              style={[
                                styles.storyLiftName,
                                {
                                  color: selfieTokens.inkPrimary,
                                  fontFamily: tokens.typography.family.heading,
                                  fontWeight: tokens.typography.weight.bold,
                                },
                              ]}
                            >
                              {r.name}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.storyLiftSummary,
                                {
                                  color: r.hasPR ? selfieTokens.accent : selfieTokens.inkMuted,
                                  fontFamily: tokens.typography.family.mono,
                                  fontWeight: tokens.typography.weight.regular,
                                },
                              ]}
                            >
                              {r.setsRepsSummary}
                            </Text>
                          </View>
                        )
                      )}
                      {model.overflowLabel && (
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.storyOverflowLabel,
                            {
                              color: selfieTokens.inkMuted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {model.overflowLabel}
                        </Text>
                      )}
                    </View>
                  </>
                )}
              </View>
            </View>
          ) : (
            /* 4:5 Flagship Editorial Spec Sheet Preview */
            <View
              style={[
                styles.specPreviewFrame,
                {
                  backgroundColor: previewTokens.color.bg.poster,
                  borderRadius: tokens.radius.sm,
                  borderColor: previewTokens.color.border.hairline,
                },
              ]}
            >
              {/* Brand Header */}
              <View style={styles.specHeadRow}>
                <View
                  style={[
                    styles.stampBar,
                    { backgroundColor: previewTokens.color.accent.ember },
                  ]}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.miniBrand,
                    {
                      color: previewTokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {`${model.brandTag} · ${model.dateLabel.toUpperCase()}`}
                </Text>
              </View>

              {/* Title + Muscles Subtitle */}
              <View style={styles.specTitleBlock}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.miniTitle,
                    {
                      color: previewTokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {model.title}
                </Text>
                {model.topMuscles.length > 0 && (
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.miniMuscles,
                      {
                        color: previewTokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {model.topMuscles.join(' · ').toUpperCase()}
                  </Text>
                )}
              </View>

              {/* 2-Column Hero Band: Left Volume + 3-col Sub-Stats | Right Anatomy + Legend */}
              <View
                style={[
                  styles.specHeroBand,
                  {
                    borderTopColor: previewTokens.color.border.hairline,
                    borderBottomColor: previewTokens.color.border.hairline,
                  },
                ]}
              >
                <View style={styles.specHeroLeft}>
                  <Text
                    style={[
                      styles.specHeroLbl,
                      {
                        color: previewTokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    TOTAL VOLUME
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    style={[
                      styles.specHeroVal,
                      {
                        color: previewTokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {model.tonnageLabel}
                  </Text>
                  <View
                    style={[
                      styles.specSubStatsRow,
                      { borderTopColor: previewTokens.color.border.hairline },
                    ]}
                  >
                    <View style={styles.specSubCell}>
                      <Text
                        style={[
                          styles.specSubLbl,
                          {
                            color: previewTokens.color.text.muted,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        DUR
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                        style={[
                          styles.specSubVal,
                          {
                            color: previewTokens.color.text.primary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {model.compactDurationLabel}
                      </Text>
                    </View>
                    <View style={styles.specSubCell}>
                      <Text
                        style={[
                          styles.specSubLbl,
                          {
                            color: previewTokens.color.text.muted,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        SETS
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                        style={[
                          styles.specSubVal,
                          {
                            color:
                              model.prCount > 0
                                ? previewTokens.color.accent.ember
                                : previewTokens.color.text.primary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {model.workingSetsLabel}
                      </Text>
                    </View>
                    <View style={styles.specSubCell}>
                      <Text
                        style={[
                          styles.specSubLbl,
                          {
                            color: previewTokens.color.text.muted,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        LIFTS
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                        style={[
                          styles.specSubVal,
                          {
                            color: previewTokens.color.text.primary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {model.totalLiftsCount}
                      </Text>
                    </View>
                  </View>
                </View>

                <View
                  style={[
                    styles.specHeroAnatomyWell,
                    {
                      backgroundColor: previewTokens.color.bg.well,
                      borderColor: previewTokens.color.border.hairline,
                    },
                  ]}
                >
                  <View style={styles.specAnatomyFigures}>
                    <MiniPosterAnatomy
                      side="front"
                      telemetry={telemetry}
                      posterTokens={previewTokens}
                      strokeColor={previewTokens.color.border.control}
                      fillBg={previewTokens.color.bg.surface1}
                      height={68}
                    />
                    <MiniPosterAnatomy
                      side="back"
                      telemetry={telemetry}
                      posterTokens={previewTokens}
                      strokeColor={previewTokens.color.border.control}
                      fillBg={previewTokens.color.bg.surface1}
                      height={68}
                    />
                  </View>
                  <View style={styles.miniLegendRow}>
                    <Text
                      style={[
                        styles.miniLegendTxt,
                        {
                          color: previewTokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      L
                    </Text>
                    {HEAT_LEVELS.map((lvl) => (
                      <View
                        key={lvl}
                        style={[
                          styles.miniLegendDot,
                          { backgroundColor: getAnatomyHeatColor(lvl, previewTokens) },
                        ]}
                      />
                    ))}
                    <Text
                      style={[
                        styles.miniLegendTxt,
                        {
                          color: previewTokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      H
                    </Text>
                  </View>
                </View>
              </View>

              {/* Single-Column Clean Session Log Table (up to 7 rows) */}
              <View style={styles.specLogTable}>
                {model.rows.slice(0, 7).map((r, idx) => (
                  <View
                    key={r.id}
                    style={[
                      styles.specLogRow,
                      idx % 2 === 0 && {
                        backgroundColor: previewTokens.color.bg.surface1,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.miniLiftName,
                        {
                          color: previewTokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      {r.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.miniLiftLine,
                        {
                          color: r.hasPR
                            ? previewTokens.color.accent.ember
                            : previewTokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {r.setsRepsSummary}
                    </Text>
                  </View>
                ))}
                {model.overflowLabel && (
                  <Text
                    style={[
                      styles.miniOverflow,
                      {
                        color: previewTokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {model.overflowLabel}
                  </Text>
                )}
              </View>

              {/* Clean Footer */}
              <View
                style={[
                  styles.specFooter,
                  { borderTopColor: previewTokens.color.border.hairline },
                ]}
              >
                <Text
                  style={[
                    styles.miniFooterMono,
                    {
                      color: previewTokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  HAKI // STRENGTH LOG
                </Text>
                <Text
                  style={[
                    styles.miniFooterMono,
                    {
                      color:
                        model.prCount > 0
                          ? previewTokens.color.accent.ember
                          : previewTokens.color.text.muted,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {model.prCount > 0 ? 'PERSONAL RECORD' : 'OFFLINE VAULT'}
                </Text>
              </View>
            </View>
          )}
        </View>
      </GestureDetector>

      {/* Recessed Aspect Switcher + Dark / Light Toggle + Photo Picker */}
      <SegmentedControl<PosterAspect>
        compact
        value={aspect}
        onChange={setAspect}
        options={[
          { value: '4:5', label: '4:5 Summary' },
          { value: '9:16', label: '9:16 Selfie' },
        ]}
      />

      <View style={styles.secondaryControlsRow}>
        <View style={styles.flexOne}>
          <SegmentedControl<ThemeMode>
            compact
            value={posterTheme}
            onChange={setPosterTheme}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photoUri ? 'Change selfie photo' : 'Add selfie photo'}
          hitSlop={COMPACT_HIT_SLOP}
          onPress={() => void handlePickPhoto()}
          style={({ pressed }) => [
            styles.photoBtn,
            {
              backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
              borderRadius: tokens.radius.sm,
              borderColor: tokens.color.border.hairline,
            },
          ]}
        >
          <CameraIcon size={14} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.photoBtnText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Photo
          </Text>
        </Pressable>
        {photoUri && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
            hitSlop={COMPACT_HIT_SLOP}
            onPress={() => {
              haptics.lightTick();
              setPhotoUri(null);
            }}
            style={[
              styles.clearPhotoBtn,
              {
                backgroundColor: tokens.color.bg.surface2,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <XIcon size={15} color={tokens.color.semantic.danger} />
          </Pressable>
        )}
      </View>

      {toastMsg && (
        <View
          style={[
            styles.toastStrip,
            {
              backgroundColor: tokens.color.accent.emberTint,
              borderRadius: tokens.radius.sm,
            },
          ]}
        >
          <View
            style={[
              styles.toastBar,
              { backgroundColor: tokens.color.accent.ember },
            ]}
          />
          <Text
            style={[
              styles.toastText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.monoBold,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            {toastMsg}
          </Text>
        </View>
      )}

      {renderInlineActions && (
        <SharePosterActionRow
          exporting={exporting}
          onShare={() => void handleExport('share')}
          onSave={() => void handleExport('save')}
          onDone={onDone}
        />
      )}
    </View>
  );
}

export function SharePosterContent({
  workout,
  onDone,
}: SharePosterContentProps): React.JSX.Element {
  const controller = useSharePosterController(workout);
  return <SharePosterBody controller={controller} renderInlineActions onDone={onDone} />;
}

export interface SharePosterSheetProps {
  readonly visible: boolean;
  readonly workout: WorkoutRecord | null;
  readonly onClose: () => void;
}

function SharePosterSheetInner({
  visible,
  workout,
  onClose,
}: {
  readonly visible: boolean;
  readonly workout: WorkoutRecord;
  readonly onClose: () => void;
}): React.JSX.Element {
  const controller = useSharePosterController(workout);
  return (
    <SheetScaffold
      visible={visible}
      compactHeader
      title="Share Poster"
      subtitle={`${formatDateShort(workout.dateKey)} · ${getWorkingSetsCount(workout)} sets`}
      onClose={onClose}
      footer={
        <SharePosterActionRow
          exporting={controller.exporting}
          onShare={() => void controller.handleExport('share')}
          onSave={() => void controller.handleExport('save')}
        />
      }
    >
      <SharePosterBody controller={controller} renderInlineActions={false} />
    </SheetScaffold>
  );
}

export function SharePosterSheet({
  visible,
  workout,
  onClose,
}: SharePosterSheetProps): React.JSX.Element | null {
  if (!workout) return null;
  return <SharePosterSheetInner visible={visible} workout={workout} onClose={onClose} />;
}

const styles = StyleSheet.create({
  root: {
    gap: 8,
  },
  flexOne: {
    flex: 1,
  },
  previewStage: {
    height: 312,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  specPreviewFrame: {
    aspectRatio: 4 / 5,
    height: 292,
    padding: 10,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  storyPreviewFrame: {
    aspectRatio: 9 / 16,
    height: 292,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
  },
  storyPhotoLayer: {
    zIndex: 0,
  },
  storyTopScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 46,
    zIndex: 1,
  },
  storyBottomScrim: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '44%',
    opacity: 0.42,
    zIndex: 1,
  },
  storyStampRow: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    zIndex: 2,
  },
  storyStampText: {
    fontSize: 7.5,
    letterSpacing: 0.45,
    includeFontPadding: false,
  },
  storyBottomOverlay: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    padding: 9,
    borderRadius: 14,
    gap: 5,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 2,
  },
  storyTitle: {
    fontSize: 11.5,
    lineHeight: 14,
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  storyStatGrid: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  storyStatCell: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  storyStatLbl: {
    fontSize: 6.5,
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  storyStatVal: {
    fontSize: 10,
    lineHeight: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  storyRule: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  storyLiftStack: {
    gap: 4,
  },
  storyLiftStackCompact: {
    gap: 2,
  },
  storyLiftCompactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  storyLiftCompactName: {
    flex: 1,
    minWidth: 0,
    fontSize: 7.5,
    lineHeight: 10,
    includeFontPadding: false,
  },
  storyLiftCompactSummary: {
    fontSize: 7,
    lineHeight: 10,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  storyLiftItem: {
    width: '100%',
  },
  storyLiftName: {
    width: '100%',
    fontSize: 8.5,
    lineHeight: 11,
    includeFontPadding: false,
  },
  storyLiftSummary: {
    width: '100%',
    marginTop: 1,
    fontSize: 7.5,
    lineHeight: 10,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  storyOverflowLabel: {
    fontSize: 7.5,
    lineHeight: 10,
    includeFontPadding: false,
  },
  specHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stampBar: {
    width: 2.5,
    height: 11,
  },
  miniBrand: {
    fontSize: 8.2,
    letterSpacing: 0.65,
  },
  specTitleBlock: {
    gap: 2,
  },
  miniTitle: {
    fontSize: 13,
    lineHeight: 15,
    letterSpacing: -0.25,
  },
  miniMuscles: {
    fontSize: 6.4,
    letterSpacing: 0.45,
  },
  specHeroBand: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 7,
    gap: 8,
  },
  specHeroLeft: {
    flex: 56,
    justifyContent: 'space-between',
    gap: 3,
  },
  specHeroLbl: {
    fontSize: 6.2,
    letterSpacing: 0.5,
  },
  specHeroVal: {
    fontSize: 17,
    letterSpacing: -0.35,
    fontVariant: ['tabular-nums'],
  },
  specSubStatsRow: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
    gap: 6,
  },
  specSubCell: {
    flex: 1,
    minWidth: 0,
  },
  specSubLbl: {
    fontSize: 5.8,
    letterSpacing: 0.35,
  },
  specSubVal: {
    fontSize: 8.5,
    fontVariant: ['tabular-nums'],
  },
  specHeroAnatomyWell: {
    flex: 44,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
  },
  specAnatomyFigures: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  miniLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
  miniLegendTxt: {
    fontSize: 5.5,
  },
  miniLegendDot: {
    width: 6,
    height: 3,
    borderRadius: 1,
  },
  specLogTable: {
    gap: 2.5,
  },
  specLogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
    paddingVertical: 2.5,
    borderRadius: 3,
    gap: 6,
  },
  miniLiftName: {
    flex: 1,
    fontSize: 7.6,
  },
  miniLiftLine: {
    fontSize: 7.2,
    fontVariant: ['tabular-nums'],
  },
  miniOverflow: {
    fontSize: 6.5,
    paddingHorizontal: 5,
  },
  specFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 5,
  },
  miniFooterMono: {
    fontSize: 6.5,
    letterSpacing: 0.35,
    fontVariant: ['tabular-nums'],
  },
  secondaryControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  photoBtn: {
    height: 36,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  photoBtnText: {
    fontSize: 12.5,
  },
  clearPhotoBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  toastBar: {
    width: 2.5,
  },
  toastText: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    fontSize: 11.5,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sharePrimaryBtn: {
    flex: 1.3,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  sharePrimaryText: {
    fontSize: 15,
  },
  saveSecondaryBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  doneSecondaryBtn: {
    flex: 0.9,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  saveSecondaryText: {
    fontSize: 14,
  },
});
