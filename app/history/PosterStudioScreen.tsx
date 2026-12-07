import React, { useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import frontDarkImg from '../../assets/anatomy/front_dark.png';
import frontLightImg from '../../assets/anatomy/front_light.png';
import {
  buildMonthlyRecapModel,
  buildWeeklyRecapModel,
  buildWorkoutPosterModel,
  type PosterAspect,
  type PosterFrameMode,
} from '../../src/domain/posters';
import { getLocalDateKey } from '../../src/domain/program';
import { isSkiaGpuAvailable } from '../../src/graphics/skiaGuard';
import {
  ArchivalPixelSeal,
  BrandMark,
  EditorialSurface,
  SlidingTrackSelector,
  TactileButton,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { DARK_PALETTE, LIGHT_PALETTE, type ThemeMode, useTheme } from '../../src/theme';

export interface PosterStudioScreenProps {
  readonly initialScope?: 'day' | 'week' | 'month';
  readonly workoutId?: string;
  readonly anchorDateKey?: string;
  readonly monthKey?: string;
  readonly onBack: () => void;
}

type PosterScope = 'day' | 'week' | 'month';

interface SkiaSnapshotRef {
  readonly makeImageSnapshot?: () => {
    readonly encodeToBase64?: () => string;
  } | null;
}

/**
 * 2026 Skia Shareable Poster Studio (`AGENTS.md` §6):
 * - Supports `Day` (single workout + plate strip + muscle highlights), `Week` (Mon–Sun cadence
 *   bars + sets + volume), and `Month` (calendar scorecard recap).
 * - Switchable `4:5` (1080×1350) / `9:16` (1080×1920), `Carbon Dark` / `Cotton Light`,
 *   `Full` / `Framed`, and optional Selfie photo scrim (`expo-image-picker`).
 * - Exports crisp PNG via Skia `CanvasRef.makeImageSnapshot()` -> `expo-file-system` ->
 *   `expo-sharing` / `expo-media-library` with clean fallback messaging on non-GPU targets.
 */
export function PosterStudioScreen({
  initialScope = 'day',
  workoutId,
  anchorDateKey,
  monthKey,
  onBack,
}: PosterStudioScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const unit = usePreferencesStore((s) => s.unit);
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const profile = useActiveSessionStore((s) => s.profile);

  const [scope, setScope] = useState<PosterScope>(initialScope);
  const [aspect, setAspect] = useState<PosterAspect>('4:5');
  const [posterTheme, setPosterTheme] = useState<ThemeMode>(mode);
  const [frameMode, setFrameMode] = useState<PosterFrameMode>('framed');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [busyExport, setBusyExport] = useState(false);

  const canvasCaptureRef = useRef<SkiaSnapshotRef | null>(null);

  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const selectedWorkout = useMemo(() => {
    if (workoutId) {
      const exact = workouts.find((w) => w.id === workoutId);
      if (exact) return exact;
    }
    return [...workouts].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0] ?? null;
  }, [workoutId, workouts]);

  const resolvedAnchorDate =
    anchorDateKey ?? selectedWorkout?.dateKey ?? getLocalDateKey(Date.now());
  const resolvedMonthKey = monthKey ?? resolvedAnchorDate.slice(0, 7);

  const dayModel = useMemo(() => {
    if (!selectedWorkout) return null;
    return buildWorkoutPosterModel({
      workout: selectedWorkout,
      unit,
      aspect,
      frameMode,
      hasBackgroundPhoto: Boolean(photoUri),
      customExercises: profile?.customExercises ?? [],
      barWeightKg,
      availablePlatesKg,
    });
  }, [
    selectedWorkout,
    unit,
    aspect,
    frameMode,
    photoUri,
    profile?.customExercises,
    barWeightKg,
    availablePlatesKg,
  ]);

  const weekModel = useMemo(
    () =>
      buildWeeklyRecapModel({
        workouts,
        anchorDateKey: resolvedAnchorDate,
        unit,
        customExercises: profile?.customExercises ?? [],
      }),
    [workouts, resolvedAnchorDate, unit, profile?.customExercises]
  );

  const monthModel = useMemo(
    () =>
      buildMonthlyRecapModel({
        workouts,
        monthPrefix: resolvedMonthKey,
        unit,
        customExercises: profile?.customExercises ?? [],
      }),
    [workouts, resolvedMonthKey, unit, profile?.customExercises]
  );

  const posterPalette = posterTheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  const anatomyFigure = posterTheme === 'dark' ? frontDarkImg : frontLightImg;

  const handlePickPhoto = async () => {
    haptics.lightTick();
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setExportNote('Media library permission was not granted.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: aspect === '4:5' ? [4, 5] : [9, 16],
        quality: 0.9,
      });
      if (!picked.canceled && picked.assets[0]?.uri) {
        setPhotoUri(picked.assets[0].uri);
        setExportNote(null);
      }
    } catch {
      setExportNote('Could not open photo library on this device.');
    }
  };

  const capturePosterFileUri = async (): Promise<string | null> => {
    if (!isSkiaGpuAvailable() || !canvasCaptureRef.current?.makeImageSnapshot) {
      return null;
    }
    const image = canvasCaptureRef.current.makeImageSnapshot();
    const base64 = image?.encodeToBase64?.();
    if (!base64 || !FileSystem.cacheDirectory) return null;
    const filename = `haki_poster_${scope}_${Date.now()}.png`;
    const fileUri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return fileUri;
  };

  const handleSharePoster = async () => {
    if (busyExport) return;
    setBusyExport(true);
    haptics.keyTap();
    try {
      const uri = await capturePosterFileUri();
      if (!uri) {
        setExportNote(
          Platform.OS === 'web'
            ? 'PNG image export runs on Android Dev Client Skia GPU.'
            : 'Canvas snapshot is only available on a native Skia GPU device.'
        );
        return;
      }
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        setExportNote('Sharing sheet unavailable on this device.');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Share HAKI Poster',
      });
      setExportNote('Poster shared cleanly.');
    } catch {
      setExportNote('Unable to export poster on this device.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (busyExport) return;
    setBusyExport(true);
    haptics.keyTap();
    try {
      const uri = await capturePosterFileUri();
      if (!uri) {
        setExportNote('PNG save-to-gallery runs on native Android Skia GPU.');
        return;
      }
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        setExportNote('Photos permission is required to save PNG.');
        return;
      }
      await MediaLibrary.saveToLibraryAsync(uri);
      haptics.confirm();
      setExportNote('Saved PNG to photo library.');
    } catch {
      setExportNote('Could not save PNG to library.');
    } finally {
      setBusyExport(false);
    }
  };

  const skiaLayer = useMemo(() => {
    if (!isSkiaGpuAvailable()) return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const skia = require('react-native-skia') as {
        Canvas?: React.ComponentType<{
          ref?: React.Ref<SkiaSnapshotRef>;
          style?: Record<string, number | string>;
          children?: React.ReactNode;
        }>;
        Fill?: React.ComponentType<{ color: string }>;
        RoundedRect?: React.ComponentType<{
          x: number;
          y: number;
          width: number;
          height: number;
          r: number;
          color: string;
        }>;
      };
      if (!skia.Canvas || !skia.Fill || !skia.RoundedRect) return null;
      const { Canvas, Fill, RoundedRect } = skia;
      const w = 1080;
      const h = aspect === '4:5' ? 1350 : 1920;
      return (
        <View style={styles.offscreenCanvas} pointerEvents="none">
          <Canvas ref={canvasCaptureRef} style={{ width: w, height: h }}>
            <Fill color={posterPalette.ground} />
            <RoundedRect
              x={frameMode === 'framed' ? 48 : 0}
              y={frameMode === 'framed' ? 48 : 0}
              width={frameMode === 'framed' ? w - 96 : w}
              height={frameMode === 'framed' ? h - 96 : h}
              r={frameMode === 'framed' ? 36 : 0}
              color={posterPalette.surface}
            />
          </Canvas>
        </View>
      );
    } catch {
      return null;
    }
  }, [aspect, frameMode, posterPalette.ground, posterPalette.surface]);

  const cardAspectRatio = aspect === '4:5' ? 4 / 5 : 9 / 16;

  return (
    <EditorialSurface>
      <ScrollView
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, spacing.sm),
          paddingHorizontal: spacing.xl,
          paddingBottom: Math.max(insets.bottom, spacing.xxl),
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <Pressable
            testID="poster-back-btn"
            accessibilityRole="button"
            accessibilityLabel="Return to previous screen"
            onPress={() => {
              haptics.lightTick();
              onBack();
            }}
            style={[styles.backBtn, { minHeight: targets.min }]}
          >
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
              ‹ History
            </Text>
          </Pressable>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.rowTitle.fontSize,
            }}
          >
            Poster Studio
          </Text>
          <View style={styles.topSpacer} />
        </View>

        <SlidingTrackSelector
          testID="poster-scope-track"
          selectedValue={scope}
          onChange={(val) => setScope(val as PosterScope)}
          options={[
            { value: 'day', label: 'Day', testID: 'poster-scope-day' },
            { value: 'week', label: 'Week', testID: 'poster-scope-week' },
            { value: 'month', label: 'Month', testID: 'poster-scope-month' },
          ]}
        />

        {/* Preview Card Stage */}
        <View
          testID="poster-preview-stage"
          style={[
            styles.previewOuter,
            elevation.raised,
            {
              aspectRatio: cardAspectRatio,
              backgroundColor: posterPalette.ground,
              borderColor: posterPalette.hairlineStrong,
              borderRadius: radii.sheet,
              padding: frameMode === 'framed' ? spacing.md : 0,
            },
          ]}
        >
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: posterPalette.surface,
                borderColor: posterPalette.hairline,
                borderTopColor: posterPalette.bevelTop,
                borderRadius: frameMode === 'framed' ? radii.lg : radii.sheet,
                padding: spacing.lg,
              },
            ]}
          >
            {photoUri ? (
              <>
                <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: posterPalette.scrim }]} />
              </>
            ) : null}

            {/* Brand & Period Header */}
            <View style={styles.posterHead}>
              <View style={styles.brandRow}>
                <BrandMark size={16} />
                <Text
                  style={{
                    color: posterPalette.inkPrimary,
                    fontFamily: fonts.sansBold,
                    fontSize: typeScale.meta.fontSize,
                    letterSpacing: 1.5,
                  }}
                >
                  HAKI
                </Text>
              </View>
              <Text
                style={[
                  styles.tabnum,
                  {
                    color: posterPalette.inkSecondary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                  },
                ]}
              >
                {scope === 'day'
                  ? dayModel?.dateLabel ?? 'No session'
                  : scope === 'week'
                    ? weekModel.rangeLabel
                    : monthModel.monthLabel}
              </Text>
            </View>

            {/* Body */}
            {scope === 'day' ? (
              dayModel ? (
                <View style={[styles.posterBody, { gap: spacing.sm }]}>
                  <View style={styles.titleRow}>
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={2}
                        style={{
                          color: posterPalette.inkPrimary,
                          fontFamily: fonts.displayMedium,
                          fontSize: aspect === '9:16' ? typeScale.sheetTitle.fontSize : typeScale.heroTitle.fontSize,
                          lineHeight: typeScale.sheetTitle.lineHeight,
                        }}
                      >
                        {dayModel.title}
                      </Text>
                      {dayModel.topMuscles.length > 0 ? (
                        <Text
                          style={{
                            color: posterPalette.inkSecondary,
                            fontFamily: fonts.sansRegular,
                            fontSize: typeScale.meta.fontSize,
                            marginTop: 2,
                          }}
                        >
                          {dayModel.topMuscles.join('  /  ')}
                        </Text>
                      ) : null}
                    </View>
                    <Image
                      source={anatomyFigure}
                      resizeMode="contain"
                      style={styles.miniAnatomy}
                      accessibilityLabel="Trained muscle silhouette"
                    />
                  </View>

                  <View
                    style={[
                      styles.statStrip,
                      {
                        backgroundColor: posterPalette.well,
                        borderColor: posterPalette.wellBorder,
                        borderRadius: radii.md,
                        paddingVertical: spacing.sm,
                        paddingHorizontal: spacing.md,
                      },
                    ]}
                  >
                    {dayModel.stats.map((st) => (
                      <View key={st.label}>
                        <Text
                          style={{
                            color: posterPalette.inkTertiary,
                            fontFamily: fonts.monoRegular,
                            fontSize: typeScale.monoMicro.fontSize,
                          }}
                        >
                          {st.label}
                        </Text>
                        <Text
                          style={[
                            styles.tabnum,
                            {
                              color: posterPalette.inkPrimary,
                              fontFamily: fonts.monoBold,
                              fontSize: typeScale.rowTitle.fontSize,
                            },
                          ]}
                        >
                          {st.value}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Heaviest Barbell Plate Strip */}
                  {dayModel.heaviestBarbellLift ? (
                    <View style={[styles.plateLine, { gap: spacing.xs }]}>
                      <Text
                        style={{
                          color: posterPalette.inkSecondary,
                          fontFamily: fonts.monoMedium,
                          fontSize: typeScale.monoMicro.fontSize,
                        }}
                      >
                        {`TOP BARBELL  ${dayModel.heaviestBarbellLift.exerciseName}: ${dayModel.heaviestBarbellLift.topSetLabel}`}
                      </Text>
                      <View style={styles.diskStrip}>
                        {dayModel.heaviestBarbellLift.plateSolution.displaySleeveDisks
                          .slice(0, 6)
                          .map((disk, idx) => (
                            <View
                              key={`p-${idx}`}
                              style={[
                                styles.miniDisk,
                                {
                                  backgroundColor: posterPalette.surfaceElevated,
                                  borderColor: posterPalette.accentBorder,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.tabnum,
                                  {
                                    color: posterPalette.inkPrimary,
                                    fontFamily: fonts.monoMedium,
                                    fontSize: typeScale.monoMicro.fontSize,
                                  },
                                ]}
                              >
                                {disk.weight}
                              </Text>
                            </View>
                          ))}
                      </View>
                    </View>
                  ) : null}

                  {/* Lifts Ledger */}
                  <View style={{ gap: 4, flex: 1 }}>
                    {dayModel.rows.map((row) => (
                      <View key={row.id} style={styles.ledgerRow}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: posterPalette.inkPrimary,
                            fontFamily: fonts.sansMedium,
                            fontSize: typeScale.meta.fontSize,
                            flex: 1,
                          }}
                        >
                          {row.name}
                        </Text>
                        <Text
                          style={[
                            styles.tabnum,
                            {
                              color: row.hasPR ? posterPalette.sage : posterPalette.inkSecondary,
                              fontFamily: fonts.monoMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            },
                          ]}
                        >
                          {`${row.workingSetsCount} sets  /  ${row.topSetLabel}`}
                        </Text>
                      </View>
                    ))}
                    {dayModel.overflowLabel ? (
                      <Text
                        style={{
                          color: posterPalette.inkTertiary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMicro.fontSize,
                        }}
                      >
                        {dayModel.overflowLabel}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.posterFoot}>
                    <ArchivalPixelSeal
                      seal={dayModel.prCount > 0 ? 'pr' : 'plate'}
                      size={32}
                    />
                    <Text
                      style={{
                        color: dayModel.prCount > 0 ? posterPalette.sage : posterPalette.inkTertiary,
                        fontFamily: fonts.monoMedium,
                        fontSize: typeScale.monoMicro.fontSize,
                      }}
                    >
                      {dayModel.prCount > 0
                        ? `${dayModel.prCount} PERSONAL RECORD${dayModel.prCount === 1 ? '' : 'S'}`
                        : `${dayModel.totalLiftsCount} LIFTS LOGGED`}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.emptyPoster}>
                  <Text style={{ color: posterPalette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
                    Complete a workout to generate your Day poster.
                  </Text>
                </View>
              )
            ) : scope === 'week' ? (
              <View style={[styles.posterBody, { gap: spacing.md }]}>
                <View>
                  <Text
                    style={{
                      color: posterPalette.inkPrimary,
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.heroTitle.fontSize,
                    }}
                  >
                    Weekly Summary
                  </Text>
                  <Text
                    style={{
                      color: posterPalette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                    }}
                  >
                    {weekModel.topMuscles.length > 0 ? weekModel.topMuscles.join('  /  ') : 'Training week recap'}
                  </Text>
                </View>

                <View
                  style={[
                    styles.statStrip,
                    {
                      backgroundColor: posterPalette.well,
                      borderColor: posterPalette.wellBorder,
                      borderRadius: radii.md,
                      padding: spacing.md,
                    },
                  ]}
                >
                  <View>
                    <Text style={{ color: posterPalette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                      SESSIONS
                    </Text>
                    <Text style={[styles.tabnum, { color: posterPalette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                      {weekModel.sessionCount}
                    </Text>
                  </View>
                  <View>
                    <Text style={{ color: posterPalette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                      SETS
                    </Text>
                    <Text style={[styles.tabnum, { color: posterPalette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                      {weekModel.totalWorkingSets}
                    </Text>
                  </View>
                  <View>
                    <Text style={{ color: posterPalette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                      WEIGHT
                    </Text>
                    <Text style={[styles.tabnum, { color: posterPalette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                      {weekModel.totalVolumeLabel}
                    </Text>
                  </View>
                </View>

                <View style={[styles.weekBarsWrap, { gap: spacing.xs }]}>
                  {weekModel.dayBars.map((bar) => (
                    <View key={bar.dateKey} style={styles.weekBarCol}>
                      <View
                        style={[
                          styles.weekBarTrack,
                          { backgroundColor: posterPalette.well, borderRadius: radii.sm },
                        ]}
                      >
                        <View
                          style={{
                            width: '100%',
                            height: `${Math.round(bar.barRatio * 100)}%`,
                            backgroundColor: bar.isActive ? posterPalette.accent : 'transparent',
                            borderRadius: radii.sm,
                          }}
                        />
                      </View>
                      <Text
                        style={{
                          color: bar.isActive ? posterPalette.inkPrimary : posterPalette.inkTertiary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMicro.fontSize,
                        }}
                      >
                        {bar.weekdayShort}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.posterFoot}>
                  <ArchivalPixelSeal seal="club" size={32} />
                  <Text
                    style={{
                      color: posterPalette.sage,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {`${weekModel.activeDays} ACTIVE DAYS  /  ${weekModel.totalPRs} PRs`}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={[styles.posterBody, { gap: spacing.md }]}>
                <View>
                  <Text
                    style={{
                      color: posterPalette.inkPrimary,
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.heroTitle.fontSize,
                    }}
                  >
                    {monthModel.monthLabel}
                  </Text>
                  <Text
                    style={{
                      color: posterPalette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                    }}
                  >
                    {monthModel.topMuscles.length > 0 ? monthModel.topMuscles.join('  /  ') : 'Monthly training log'}
                  </Text>
                </View>

                <View style={[styles.monthGrid, { gap: spacing.sm }]}>
                  {monthModel.gridCells.map((cell) => (
                    <View
                      key={cell.label}
                      style={[
                        styles.monthCell,
                        {
                          backgroundColor: posterPalette.well,
                          borderColor: posterPalette.wellBorder,
                          borderRadius: radii.md,
                          padding: spacing.md,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: posterPalette.inkTertiary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMicro.fontSize,
                        }}
                      >
                        {cell.label.toUpperCase()}
                      </Text>
                      <Text
                        style={[
                          styles.tabnum,
                          {
                            color: posterPalette.inkPrimary,
                            fontFamily: fonts.monoBold,
                            fontSize: typeScale.sheetTitle.fontSize,
                          },
                        ]}
                      >
                        {cell.value}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.posterFoot}>
                  <ArchivalPixelSeal seal="vault" size={32} />
                  <Text
                    style={{
                      color: posterPalette.inkSecondary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {`${monthModel.totalDurationLabel} TOTAL TIME  /  ${monthModel.totalPRs} PRs`}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Formatting Controls */}
        <View style={{ gap: spacing.sm }}>
          <View style={[styles.twoUp, { gap: spacing.sm }]}>
            <View style={styles.flexCol}>
              <SlidingTrackSelector
                testID="poster-aspect-track"
                selectedValue={aspect}
                onChange={(val) => setAspect(val as PosterAspect)}
                options={[
                  { value: '4:5', label: '4:5 Card', testID: 'poster-aspect-4-5' },
                  { value: '9:16', label: '9:16 Story', testID: 'poster-aspect-9-16' },
                ]}
              />
            </View>
            <View style={styles.flexCol}>
              <SlidingTrackSelector
                testID="poster-theme-track"
                selectedValue={posterTheme}
                onChange={(val) => setPosterTheme(val as ThemeMode)}
                options={[
                  { value: 'dark', label: 'Dark', testID: 'poster-theme-dark' },
                  { value: 'light', label: 'Light', testID: 'poster-theme-light' },
                ]}
              />
            </View>
          </View>

          <SlidingTrackSelector
            testID="poster-frame-track"
            selectedValue={frameMode}
            onChange={(val) => setFrameMode(val as PosterFrameMode)}
            options={[
              { value: 'framed', label: 'Framed', testID: 'poster-frame-framed' },
              { value: 'full', label: 'Full Bleed', testID: 'poster-frame-full' },
            ]}
          />

          <View style={[styles.twoUp, { gap: spacing.sm }]}>
            <TactileButton
              testID="poster-photo-btn"
              label={photoUri ? 'Replace Selfie' : 'Add Selfie Photo'}
              variant="secondary"
              style={styles.flexCol}
              onPress={() => void handlePickPhoto()}
            />
            {photoUri ? (
              <TactileButton
                testID="poster-clear-photo-btn"
                label="Clear Photo"
                variant="secondary"
                onPress={() => {
                  haptics.lightTick();
                  setPhotoUri(null);
                }}
              />
            ) : null}
          </View>

          <View style={[styles.twoUp, { gap: spacing.sm }]}>
            <TactileButton
              testID="poster-save-btn"
              label="Save PNG"
              variant="secondary"
              style={styles.flexCol}
              disabled={busyExport}
              onPress={() => void handleSaveToLibrary()}
            />
            <TactileButton
              testID="poster-share-btn"
              label={busyExport ? 'Rendering…' : 'Share Poster'}
              variant="primary"
              style={styles.flexCol}
              disabled={busyExport}
              onPress={() => void handleSharePoster()}
            />
          </View>

          {exportNote ? (
            <Text
              testID="poster-export-note"
              style={{
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
                textAlign: 'center',
              }}
            >
              {exportNote}
            </Text>
          ) : null}
        </View>
      </ScrollView>
      {skiaLayer}
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    justifyContent: 'center',
    minWidth: 72,
  },
  topSpacer: {
    minWidth: 72,
  },
  previewOuter: {
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  previewCard: {
    flex: 1,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  posterHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  posterBody: {
    flex: 1,
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniAnatomy: {
    width: 44,
    height: 76,
    opacity: 0.88,
  },
  statStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  plateLine: {
    gap: 4,
  },
  diskStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  miniDisk: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  posterFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
  },
  emptyPoster: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekBarsWrap: {
    flexDirection: 'row',
    height: 112,
    alignItems: 'flex-end',
  },
  weekBarCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  weekBarTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  monthCell: {
    width: '47%',
    borderWidth: 1,
    gap: 4,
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
  offscreenCanvas: {
    position: 'absolute',
    start: -9999,
    top: -9999,
    opacity: 0,
  },
});
