import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Path as SvgPath } from 'react-native-svg';
import { formatLoadNumber } from '../../domain/formatters';
import { getPlateHeightRatio } from '../../domain/plates';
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
import { ShareIcon, XIcon } from '../icons/HakiIcons';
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

/**
 * HAKI 2026 Share Poster Studio (embedded in FinishWorkoutChainSheet Stage 2 AND standalone):
 * - Live `220 dp` preview rendering the exact Swiss Technical Spec Sheet (`4:5`) with Front+Back
 *   mini SVG anatomy + Live Plate Strip, OR Leica Frame Selfie Story (`9:16`).
 * - Recessed `4:5 Summary | 9:16 Selfie` switcher + Dark Obsidian / Light Ceramic Stone toggle.
 * - Bottom action bar: `Share` (`accent.emberFill`), `Save` (`bg.surface2`), and `Done` text key.
 */
export function SharePosterContent({
  workout,
  onDone,
}: SharePosterContentProps): React.JSX.Element {
  const tokens = useTheme();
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

  const previewTokens = useMemo(() => getThemeTokens(posterTheme), [posterTheme]);
  const darkTokens = useMemo(() => getThemeTokens('dark'), []);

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
      setToastMsg('Photo picker unavailable in preview.');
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
      haptics.workoutSaved();
      if (action === 'save') {
        setToastMsg(res.savedToGallery ? 'Saved to Gallery' : res.fallbackMessage ?? 'Poster ready');
      } else if (res.fallbackMessage) {
        setToastMsg(res.fallbackMessage);
      }
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to export poster.');
    } finally {
      setExporting(false);
    }
  };

  const isSelfiePreview = aspect === '9:16' && Boolean(photoUri);

  return (
    <View style={styles.root}>
      {/* Live `220 dp` Preview Stage */}
      <View
        style={[
          styles.previewStage,
          {
            backgroundColor: tokens.color.bg.well,
            borderRadius: tokens.radius.md,
            boxShadow: tokens.shadow.well,
          },
        ]}
      >
        {isSelfiePreview ? (
          /* 9:16 Leica Frame Selfie Preview */
          <View
            style={[
              styles.storyPreviewFrame,
              {
                backgroundColor: darkTokens.color.bg.canvas,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            {photoUri && (
              <Image
                source={{ uri: photoUri }}
                resizeMode="cover"
                style={StyleSheet.absoluteFill}
              />
            )}
            <View style={styles.storyStampRow}>
              <View
                style={[
                  styles.stampBar,
                  { backgroundColor: darkTokens.color.accent.ember },
                ]}
              />
              <Text
                style={[
                  styles.storyStampText,
                  {
                    color: darkTokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`${model.brandTag} · ${model.dateLabel.toUpperCase()}`}
              </Text>
            </View>

            <View
              style={[
                styles.storyBottomOverlay,
                { backgroundColor: darkTokens.color.bg.scrim },
              ]}
            >
              <View style={styles.storyBottomLeft}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.miniTitle,
                    {
                      color: darkTokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {model.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.miniEmberStat,
                    {
                      color: darkTokens.color.accent.ember,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {model.stats.map((s) => s.value).join(' · ')}
                </Text>
                {model.rows.slice(0, 3).map((r) => (
                  <Text
                    key={r.id}
                    numberOfLines={1}
                    style={[
                      styles.miniLiftLine,
                      {
                        color: darkTokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {`${r.name} · ${r.topSetLabel}`}
                  </Text>
                ))}
              </View>
              <View style={styles.miniAnatomyPair}>
                <MiniPosterAnatomy
                  side="front"
                  telemetry={telemetry}
                  posterTokens={darkTokens}
                  strokeColor={darkTokens.color.text.primary}
                  fillBg={null}
                  height={62}
                />
                <MiniPosterAnatomy
                  side="back"
                  telemetry={telemetry}
                  posterTokens={darkTokens}
                  strokeColor={darkTokens.color.text.primary}
                  fillBg={null}
                  height={62}
                />
              </View>
            </View>
          </View>
        ) : (
          /* 4:5 Swiss Technical Spec Sheet Preview */
          <View
            style={[
              styles.specPreviewFrame,
              {
                backgroundColor: previewTokens.color.bg.canvas,
                borderRadius: tokens.radius.sm,
                boxShadow: tokens.shadow.surface,
              },
            ]}
          >
            {/* Header */}
            <View style={styles.specHeadRow}>
              <View style={styles.specBrandGroup}>
                <View
                  style={[
                    styles.stampBar,
                    { backgroundColor: previewTokens.color.accent.ember },
                  ]}
                />
                <Text
                  style={[
                    styles.miniBrand,
                    {
                      color: previewTokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  HAKI
                </Text>
              </View>
              <Text
                style={[
                  styles.miniDate,
                  {
                    color: previewTokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {`${model.dateLabel.toUpperCase()} · ${model.durationLabel.toUpperCase()}`}
              </Text>
            </View>

            <Text
              numberOfLines={1}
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

            {/* Hairline Split Middle: Front+Back Anatomy | Stacked Stats */}
            <View
              style={[
                styles.specMidRow,
                {
                  borderTopColor: previewTokens.color.border.hairline,
                  borderBottomColor: previewTokens.color.border.hairline,
                },
              ]}
            >
              <View
                style={[
                  styles.specMidAnatomy,
                  { backgroundColor: previewTokens.color.bg.well },
                ]}
              >
                <MiniPosterAnatomy
                  side="front"
                  telemetry={telemetry}
                  posterTokens={previewTokens}
                  strokeColor={previewTokens.color.border.control}
                  fillBg={previewTokens.color.bg.surface1}
                  height={72}
                />
                <MiniPosterAnatomy
                  side="back"
                  telemetry={telemetry}
                  posterTokens={previewTokens}
                  strokeColor={previewTokens.color.border.control}
                  fillBg={previewTokens.color.bg.surface1}
                  height={72}
                />
              </View>
              <View style={styles.specMidStats}>
                {model.stats.map((st) => (
                  <View key={st.label} style={styles.specStatRow}>
                    <Text
                      style={[
                        styles.specStatLbl,
                        {
                          color: previewTokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {st.label}
                    </Text>
                    <Text
                      style={[
                        styles.specStatVal,
                        {
                          color: previewTokens.color.text.primary,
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
            </View>

            {/* Compact 2-Column Manifest Preview */}
            <View style={styles.miniManifestGrid}>
              {model.rows.slice(0, 4).map((r) => (
                <View key={r.id} style={styles.miniManifestCell}>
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
                    {r.topSetLabel}
                  </Text>
                </View>
              ))}
            </View>

            {/* Footer: Mini Plate Strip (when barbell lift exists) + HAKI // STRENGTH LOG */}
            <View
              style={[
                styles.specFooter,
                { borderTopColor: previewTokens.color.border.hairline },
              ]}
            >
              {model.heaviestBarbellLift ? (
                <View style={styles.miniPlateStripRow}>
                  <View style={styles.miniSleeve}>
                    <View
                      style={[
                        styles.miniBarLine,
                        { backgroundColor: previewTokens.color.text.muted },
                      ]}
                    />
                    {model.heaviestBarbellLift.plateSolution.sleeveDisks
                      .slice(0, 5)
                      .map((disk, idx) => (
                        <View
                          key={`${disk.weightKg}_${idx}`}
                          style={[
                            styles.miniDisk,
                            {
                              height: Math.max(6, Math.round(14 * getPlateHeightRatio(disk.weightKg))),
                              backgroundColor: previewTokens.color.accent.ember,
                            },
                          ]}
                        />
                      ))}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.miniFooterMono,
                      {
                        color: previewTokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {`${formatLoadNumber(model.heaviestBarbellLift.weightKg, unit)} ${unit}`}
                  </Text>
                </View>
              ) : (
                <Text
                  style={[
                    styles.miniFooterMono,
                    {
                      color: previewTokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  HAKI // STRENGTH LOG
                </Text>
              )}
              {model.overflowLabel && (
                <Text
                  style={[
                    styles.miniFooterMono,
                    {
                      color: previewTokens.color.accent.ember,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {model.overflowLabel}
                </Text>
              )}
            </View>
          </View>
        )}
      </View>

      {/* Recessed Aspect Switcher + Dark Obsidian / Light Ceramic Stone Toggle */}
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
              { value: 'dark', label: 'Obsidian' },
              { value: 'light', label: 'Ceramic' },
            ]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photoUri ? 'Change selfie photo' : 'Add selfie photo'}
          onPress={() => void handlePickPhoto()}
          style={({ pressed }) => [
            styles.photoBtn,
            {
              backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
              borderRadius: tokens.radius.sm,
            },
          ]}
        >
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
            {photoUri ? 'Photo ✓' : '+ Photo'}
          </Text>
        </Pressable>
        {photoUri && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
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
            <XIcon size={16} color={tokens.color.semantic.danger} />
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

      {/* Bottom Action Row: Share (`accent.emberFill`) + Save (`bg.surface2`) + Done text key */}
      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share 1080px workout poster"
          disabled={exporting}
          onPress={() => void handleExport('share')}
          style={({ pressed }) => [
            styles.sharePrimaryBtn,
            {
              backgroundColor: exporting
                ? tokens.color.bg.surface2
                : pressed
                  ? tokens.color.accent.ember
                  : tokens.color.accent.emberFill,
              borderRadius: tokens.radius.md,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <ShareIcon
            size={16}
            color={exporting ? tokens.color.text.muted : tokens.color.accent.onEmber}
          />
          <Text
            style={[
              styles.sharePrimaryText,
              {
                color: exporting ? tokens.color.text.muted : tokens.color.accent.onEmber,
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
          accessibilityLabel="Save 1080px poster PNG to gallery"
          disabled={exporting}
          onPress={() => void handleExport('save')}
          style={({ pressed }) => [
            styles.saveSecondaryBtn,
            {
              backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
              borderRadius: tokens.radius.md,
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
            accessibilityLabel="Done"
            onPress={() => {
              haptics.lightTick();
              onDone();
            }}
            style={styles.doneTextBtn}
          >
            <Text
              style={[
                styles.doneText,
                {
                  color: tokens.color.text.secondary,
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
    </View>
  );
}

export interface SharePosterSheetProps {
  readonly visible: boolean;
  readonly workout: WorkoutRecord | null;
  readonly onClose: () => void;
}

export function SharePosterSheet({
  visible,
  workout,
  onClose,
}: SharePosterSheetProps): React.JSX.Element | null {
  if (!workout) return null;
  return (
    <SheetScaffold
      visible={visible}
      title="Share Poster"
      subtitle="1080px Skia PNG"
      onClose={onClose}
    >
      <SharePosterContent workout={workout} onDone={onClose} />
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  flexOne: {
    flex: 1,
  },
  previewStage: {
    height: 224,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  specPreviewFrame: {
    width: 172,
    height: 206,
    padding: 10,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  storyPreviewFrame: {
    width: 120,
    height: 206,
    overflow: 'hidden',
    justifyContent: 'space-between',
    padding: 8,
  },
  storyStampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  storyStampText: {
    fontSize: 6.5,
    letterSpacing: 0.6,
  },
  storyBottomOverlay: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: 6,
    gap: 4,
  },
  storyBottomLeft: {
    flex: 1,
    gap: 2,
  },
  miniAnatomyPair: {
    flexDirection: 'row',
    gap: 2,
  },
  specHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  specBrandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stampBar: {
    width: 2,
    height: 9,
  },
  miniBrand: {
    fontSize: 8,
    letterSpacing: 0.8,
  },
  miniDate: {
    fontSize: 6.5,
    fontVariant: ['tabular-nums'],
  },
  miniTitle: {
    fontSize: 11,
    letterSpacing: -0.2,
  },
  miniEmberStat: {
    fontSize: 7.5,
    fontVariant: ['tabular-nums'],
  },
  specMidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 5,
    gap: 6,
  },
  specMidAnatomy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 2,
  },
  specMidStats: {
    flex: 1,
    gap: 3,
  },
  specStatRow: {
    gap: 0,
  },
  specStatLbl: {
    fontSize: 5.5,
    letterSpacing: 0.5,
  },
  specStatVal: {
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
  },
  miniManifestGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  miniManifestCell: {
    width: '47%',
  },
  miniLiftName: {
    fontSize: 7,
  },
  miniLiftLine: {
    fontSize: 6.5,
    fontVariant: ['tabular-nums'],
  },
  specFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
  },
  miniPlateStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniSleeve: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    gap: 1.5,
    paddingHorizontal: 3,
  },
  miniBarLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1.5,
  },
  miniDisk: {
    width: 3,
    borderRadius: 1,
  },
  miniFooterMono: {
    fontSize: 6.5,
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  secondaryControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  photoBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtnText: {
    fontSize: 13,
  },
  clearPhotoBtn: {
    width: 44,
    height: 44,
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
    paddingVertical: 9,
    paddingHorizontal: 10,
    fontSize: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sharePrimaryBtn: {
    flex: 5,
    minHeight: 50,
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
    flex: 3,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  saveSecondaryText: {
    fontSize: 14,
  },
  doneTextBtn: {
    minHeight: 50,
    minWidth: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  doneText: {
    fontSize: 14,
  },
});
