import React, { useMemo, useRef, useState } from 'react';
import { Image, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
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
  CardSurface,
  EditorialSurface,
  EditorialToggleRow,
  ScreenHeader,
  SlidingTrackSelector,
  TactileButton,
  WidgetErrorBoundary,
  useBottomOverlayHeight,
} from '../../src/kit';
import { DirectionPanel, ExpandableSection, useScrollDepth } from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme, DARK_PALETTE, LIGHT_PALETTE, type ThemeMode } from '../../src/theme';
import type { PosterSkiaOffscreenProps, SkiaSnapshotRef } from './PosterSkiaOffscreen';

export interface PosterStudioScreenProps {
  readonly initialScope?: 'day' | 'week' | 'month' | 'quarter';
  readonly workoutId?: string;
  readonly anchorDateKey?: string;
  readonly monthKey?: string;
  readonly onBack: () => void;
}

type PosterScope = 'day' | 'week' | 'month';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
}

/**
 * 2026 Skia Shareable Poster Studio (`AGENTS.md` §6):
 * - Supports `Day`, `Week`, and `Month` posters with `4:5` / `9:16`, `Daylight Paper` / `Dark Carbon`,
 *   `Framed` / `Full`, optional Selfie photo scrim, and toggleable `Author Badge` stamp.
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
  const { palette, fonts, typeScale, radii, spacing, elevation, mode } = useTheme();
  const scrollDepth = useScrollDepth({ baseSpotX: 0.5, baseSpotY: 0.28 });
  const bottomOverlayPadding = useBottomOverlayHeight();
  const unit = usePreferencesStore((s) => s.unit);
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const profileDisplayName = usePreferencesStore((s) => s.profileDisplayName);
  const profileAvatarUri = usePreferencesStore((s) => s.profileAvatarUri);
  const profile = useActiveSessionStore((s) => s.profile);

  const [scope, setScope] = useState<PosterScope>(
    initialScope === 'quarter' ? 'month' : initialScope
  );
  const [scopeDirection, setScopeDirection] = useState<1 | -1>(1);
  const [aspect, setAspect] = useState<PosterAspect>('4:5');
  const [posterTheme, setPosterTheme] = useState<ThemeMode>(mode);
  const [frameMode, setFrameMode] = useState<PosterFrameMode>('framed');
  const [showAuthorBadge, setShowAuthorBadge] = useState(true);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [needsPhotoPermission, setNeedsPhotoPermission] = useState(false);
  const [busyExport, setBusyExport] = useState(false);

  const handleScopeChange = (nextScope: PosterScope) => {
    const order: readonly PosterScope[] = ['day', 'week', 'month'];
    setScopeDirection(order.indexOf(nextScope) >= order.indexOf(scope) ? 1 : -1);
    setScope(nextScope);
  };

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
  const authorName = profileDisplayName.trim() || 'Athlete';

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
    setNeedsPhotoPermission(false);
    haptics.keyTap();
    try {
      const uri = await capturePosterFileUri();
      if (!uri) {
        setExportNote(
          Platform.OS === 'web'
            ? 'Direct library saving is not supported on web. Run on Android Dev Client to export PNGs.'
            : 'Canvas snapshot is only available on a native Skia GPU device.'
        );
        return;
      }
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        setExportNote('Sharing sheet is unavailable on this device.');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Share HAKI Poster',
      });
      setExportNote('Poster shared cleanly.');
    } catch {
      setExportNote('Could not share poster image on this device.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (busyExport) return;
    setBusyExport(true);
    setNeedsPhotoPermission(false);
    haptics.keyTap();
    try {
      if (Platform.OS === 'web') {
        setExportNote('Direct library saving is not supported here. Use Share Poster instead.');
        return;
      }
      const existingPerm =
        typeof MediaLibrary.getPermissionsAsync === 'function'
          ? await MediaLibrary.getPermissionsAsync()
          : null;
      const perm = existingPerm?.granted
        ? existingPerm
        : await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        setNeedsPhotoPermission(true);
        setExportNote(
          'Photo library permission was denied. Allow photo access in Settings, or share directly.'
        );
        return;
      }
      const uri = await capturePosterFileUri();
      if (!uri) {
        setExportNote(
          'Could not write poster image to storage on this device. Use Share instead.'
        );
        return;
      }
      await MediaLibrary.saveToLibraryAsync(uri);
      haptics.confirm();
      setExportNote('Saved PNG to photo library.');
    } catch {
      setExportNote('Could not write poster image to storage. Use Share instead.');
    } finally {
      setBusyExport(false);
    }
  };

  const skiaLayer = useMemo(() => {
    if (!isSkiaGpuAvailable()) return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('./PosterSkiaOffscreen') as {
        PosterSkiaOffscreen?: React.ComponentType<PosterSkiaOffscreenProps>;
      };
      if (!mod.PosterSkiaOffscreen) return null;
      const OffscreenComp = mod.PosterSkiaOffscreen;
      return (
        <OffscreenComp
          canvasRef={canvasCaptureRef}
          scope={scope}
          aspect={aspect}
          frameMode={frameMode}
          posterTheme={posterTheme}
          photoUri={photoUri}
          dayModel={dayModel}
          weekModel={weekModel}
          monthModel={monthModel}
        />
      );
    } catch {
      return null;
    }
  }, [
    scope,
    aspect,
    frameMode,
    posterTheme,
    photoUri,
    dayModel,
    weekModel,
    monthModel,
  ]);

  const cardAspectRatio = aspect === '4:5' ? 4 / 5 : 9 / 16;

  const renderAuthorFooterStamp = (sealType: 'pr' | 'plate' | 'club' | 'vault', rightText: string, rightColor: string) => (
    <View style={styles.posterFoot}>
      {showAuthorBadge ? (
        <View style={styles.authorPill}>
          <View
            style={[
              styles.authorAvatar,
              {
                backgroundColor: posterPalette.surfaceElevated,
                borderColor: posterPalette.hairlineStrong,
              },
            ]}
          >
            {profileAvatarUri ? (
              <Image source={{ uri: profileAvatarUri }} style={styles.authorAvatarImg} resizeMode="cover" />
            ) : (
              <Text
                style={{
                  color: posterPalette.inkPrimary,
                  fontFamily: fonts.displayMedium,
                  fontSize: 10,
                }}
              >
                {getInitials(authorName)}
              </Text>
            )}
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: posterPalette.inkSecondary,
              fontFamily: fonts.sansMedium,
              fontSize: 11,
              maxWidth: 110,
            }}
          >
            {authorName}
          </Text>
        </View>
      ) : (
        <ArchivalPixelSeal seal={sealType} size={32} />
      )}
      <Text
        style={{
          color: rightColor,
          fontFamily: fonts.monoMedium,
          fontSize: typeScale.monoMicro.fontSize,
        }}
      >
        {rightText}
      </Text>
    </View>
  );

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
        <ScreenHeader
          title="Poster Studio"
          backLabel="Back"
          backTestID="poster-back-btn"
          onBack={onBack}
          scrollDividerStyle={scrollDepth.headerDividerStyle}
        />

        <SlidingTrackSelector
          testID="poster-scope-track"
          selectedValue={scope}
          onChange={(val) => handleScopeChange(val as PosterScope)}
          options={[
            { value: 'day', label: 'Day', testID: 'poster-scope-day' },
            { value: 'week', label: 'Week', testID: 'poster-scope-week' },
            { value: 'month', label: 'Month', testID: 'poster-scope-month' },
          ]}
        />

        {/* Preview Card Stage */}
        <WidgetErrorBoundary label="Poster Preview">
          <DirectionPanel activeKey={`${scope}-${aspect}`} direction={scopeDirection}>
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
                              {dayModel.topMuscles.join(', ')}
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

                      {/* Exercise Ledger (Clamped Fixed Slots preventing overflow) */}
                      {(() => {
                        const maxRows = aspect === '9:16' ? 6 : 4;
                        const visibleRows = dayModel.rows.slice(0, maxRows);
                        const hiddenCount = Math.max(0, dayModel.totalLiftsCount - visibleRows.length);
                        return (
                          <View style={{ gap: 4, flex: 1, minHeight: 0, overflow: 'hidden' }}>
                            {visibleRows.map((row) => (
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
                                  {`${row.workingSetsCount} ${row.workingSetsCount === 1 ? 'set' : 'sets'}   ${row.topSetLabel}`}
                                </Text>
                              </View>
                            ))}
                            {hiddenCount > 0 ? (
                              <Text
                                testID="poster-overflow-label"
                                style={{
                                  color: posterPalette.inkTertiary,
                                  fontFamily: fonts.monoRegular,
                                  fontSize: typeScale.monoMicro.fontSize,
                                }}
                              >
                                {`+${hiddenCount} more ${hiddenCount === 1 ? 'exercise' : 'exercises'}`}
                              </Text>
                            ) : null}
                          </View>
                        );
                      })()}

                      {renderAuthorFooterStamp(
                        dayModel.prCount > 0 ? 'pr' : 'plate',
                        dayModel.prCount > 0
                          ? `${dayModel.prCount} PERSONAL RECORD${dayModel.prCount === 1 ? '' : 'S'}`
                          : `${dayModel.totalLiftsCount} ${dayModel.totalLiftsCount === 1 ? 'EXERCISE' : 'EXERCISES'} LOGGED`,
                        dayModel.prCount > 0 ? posterPalette.sage : posterPalette.inkTertiary
                      )}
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
                        {weekModel.topMuscles.length > 0 ? weekModel.topMuscles.join(', ') : 'Training week recap'}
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

                    {renderAuthorFooterStamp(
                      'club',
                      `${weekModel.activeDays} ACTIVE DAYS   ${weekModel.totalPRs} PRs`,
                      posterPalette.sage
                    )}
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
                        {monthModel.topMuscles.length > 0 ? monthModel.topMuscles.join(', ') : 'Monthly training log'}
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

                    {renderAuthorFooterStamp(
                      'vault',
                      `${monthModel.totalDurationLabel} TOTAL TIME   ${monthModel.totalPRs} PRs`,
                      posterPalette.inkSecondary
                    )}
                  </View>
                )}
              </View>
            </View>
          </DirectionPanel>
        </WidgetErrorBoundary>

        {/* Formatting Controls */}
        <CardSurface
          elevationLevel="surface"
          radius={radii.lg}
          padding={spacing.md}
          style={{ gap: spacing.sm }}
        >
          <SlidingTrackSelector
            testID="poster-theme-track"
            selectedValue={posterTheme}
            onChange={(val) => setPosterTheme(val as ThemeMode)}
            options={[
              { value: 'light', label: 'Daylight Paper', testID: 'poster-theme-light' },
              { value: 'dark', label: 'Dark Carbon', testID: 'poster-theme-dark' },
            ]}
          />

          <SlidingTrackSelector
            testID="poster-aspect-track"
            selectedValue={aspect}
            onChange={(val) => setAspect(val as PosterAspect)}
            options={[
              { value: '4:5', label: '4:5 Feed', testID: 'poster-aspect-4-5' },
              { value: '9:16', label: '9:16 Story', testID: 'poster-aspect-9-16' },
            ]}
          />

          <SlidingTrackSelector
            testID="poster-frame-track"
            selectedValue={frameMode}
            onChange={(val) => setFrameMode(val as PosterFrameMode)}
            options={[
              { value: 'framed', label: 'Framed', testID: 'poster-frame-framed' },
              { value: 'full', label: 'Full', testID: 'poster-frame-full' },
            ]}
          />

          <EditorialToggleRow
            testID="poster-author-badge-toggle"
            title={`Author Badge   ${authorName}`}
            subtitle="Show avatar and name stamp in poster footer."
            accessibilityLabel="Toggle author badge on poster"
            value={showAuthorBadge}
            onValueChange={setShowAuthorBadge}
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
              loading={busyExport}
              disabled={busyExport}
              onPress={() => void handleSaveToLibrary()}
            />
            <TactileButton
              testID="poster-share-btn"
              label={busyExport ? 'Rendering…' : 'Share Poster'}
              variant="primary"
              style={styles.flexCol}
              loading={busyExport}
              disabled={busyExport}
              onPress={() => void handleSharePoster()}
            />
          </View>

          <ExpandableSection expanded={Boolean(exportNote)}>
            {exportNote ? (
              <View
                style={{
                  gap: spacing.xs,
                  padding: spacing.sm,
                  borderRadius: radii.md,
                  backgroundColor: palette.well,
                  borderWidth: 1,
                  borderColor: palette.wellBorder,
                }}
              >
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
                <View style={[styles.twoUp, { gap: spacing.sm }]}>
                  {needsPhotoPermission ? (
                    <TactileButton
                      testID="poster-open-settings-btn"
                      label="Allow photo access"
                      variant="secondary"
                      style={styles.flexCol}
                      onPress={() => void Linking.openSettings()}
                    />
                  ) : null}
                  {exportNote !== 'Saved PNG to photo library.' &&
                  exportNote !== 'Poster shared cleanly.' ? (
                    <TactileButton
                      testID="poster-share-fallback-btn"
                      label="Share instead"
                      variant="secondary"
                      style={styles.flexCol}
                      onPress={() => void handleSharePoster()}
                    />
                  ) : null}
                </View>
              </View>
            ) : null}
          </ExpandableSection>
        </CardSurface>
      </ScrollView>
      {skiaLayer}
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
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
    flexShrink: 0,
  },
  authorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  authorAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  authorAvatarImg: {
    width: '100%',
    height: '100%',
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
});
