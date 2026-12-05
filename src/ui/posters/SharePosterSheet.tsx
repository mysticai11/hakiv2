import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  buildWorkoutPosterModel,
  type PosterAspect,
  type PosterFrameMode,
} from '../../domain/posters';
import type { WorkoutRecord } from '../../domain/types';
import { renderAndExportWorkoutPoster } from '../../graphics/posters/skiaPosterRenderer';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../primitives/Button';
import { SegmentedControl } from '../primitives/SegmentedControl';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface SharePosterContentProps {
  readonly workout: WorkoutRecord;
  readonly onDone?: () => void;
}

/**
 * Reusable Share Poster interactive studio (used standalone AND embedded inside
 * `FinishWorkoutChainSheet`'s single mounted TrueSheet for zero-flash transitions).
 * - Aspect (`4:5` Feed / `9:16` Story) & Frame (`Full` / `Framed`) controls.
 * - Single-line `Photo` button + accessible `Remove` icon.
 * - Unobstructed `Saved to Gallery` toast banner above footer actions.
 */
export function SharePosterContent({
  workout,
}: SharePosterContentProps): React.JSX.Element {
  const tokens = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const themeMode = usePreferencesStore((s) => s.theme);
  const customExercises = useActiveSessionStore((s) => s.profile?.customExercises ?? []);

  const [aspect, setAspect] = useState<PosterAspect>('4:5');
  const [frameMode, setFrameMode] = useState<PosterFrameMode>('full');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const model = useMemo(
    () =>
      buildWorkoutPosterModel({
        workout,
        unit,
        aspect,
        frameMode,
        hasBackgroundPhoto: Boolean(photoUri),
        customExercises,
      }),
    [workout, unit, aspect, frameMode, photoUri, customExercises]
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
        themeMode,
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

  return (
    <View style={styles.root}>
      {/* Controls Row */}
      <View style={styles.controlsRow}>
        <View style={styles.flexOne}>
          <SegmentedControl<PosterAspect>
            compact
            value={aspect}
            onChange={setAspect}
            options={[
              { value: '4:5', label: '4:5 Feed' },
              { value: '9:16', label: '9:16 Story' },
            ]}
          />
        </View>
        <View style={styles.flexOne}>
          <SegmentedControl<PosterFrameMode>
            compact
            value={frameMode}
            onChange={setFrameMode}
            options={[
              { value: 'full', label: 'Full' },
              { value: 'framed', label: 'Framed' },
            ]}
          />
        </View>
      </View>

      {/* Single-line Photo Bar + Accessible Remove Icon */}
      <View style={styles.photoRow}>
        <Button
          label={photoUri ? 'Change photo' : 'Add photo'}
          tier="secondary"
          compact
          onPress={() => void handlePickPhoto()}
        />
        {photoUri && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove background photo"
            hitSlop={8}
            onPress={() => {
              haptics.lightTick();
              setPhotoUri(null);
            }}
            style={[
              styles.removePhotoBtn,
              {
                backgroundColor: tokens.color.control.destructiveBg,
                borderColor: tokens.color.control.destructiveBorder,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <Text style={[styles.removePhotoText, { color: tokens.color.control.destructiveInk }]}>
              ✕ Remove
            </Text>
          </Pressable>
        )}
      </View>

      {/* Live Preview Canvas (`4:5` or `9:16`) */}
      <View
        style={[
          styles.previewOuter,
          {
            aspectRatio: aspect === '9:16' ? 9 / 14 : 4 / 5,
            backgroundColor: tokens.color.bg.canvas,
            borderColor: tokens.color.border.strong,
            borderRadius: tokens.radius.lg,
            padding: frameMode === 'framed' ? 14 : 8,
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

        <View
          style={[
            styles.previewCard,
            {
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.md,
              opacity: photoUri ? 0.92 : 1,
              marginTop: photoUri ? 'auto' : 0,
            },
          ]}
        >
          <View style={styles.previewHead}>
            <Text
              style={[
                styles.brandMono,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.monoBold,
                },
              ]}
            >
              {model.brandTag}
            </Text>
            <Text
              style={[
                styles.dateMono,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {model.dateLabel}
            </Text>
          </View>

          <Text
            numberOfLines={2}
            style={[
              styles.posterTitle,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
              },
            ]}
          >
            {model.title}
          </Text>

          <View
            style={[
              styles.statsWell,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            {model.stats.map((st) => (
              <View key={st.label} style={styles.statCol}>
                <Text style={[styles.statLabel, { color: tokens.color.text.muted }]}>
                  {st.label}
                </Text>
                <Text
                  style={[
                    styles.statVal,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                    },
                  ]}
                >
                  {st.value}
                </Text>
              </View>
            ))}
          </View>

          {model.topMuscles.length > 0 && (
            <Text
              style={[
                styles.musclesLine,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {model.topMuscles.join(' · ')}
            </Text>
          )}

          <View style={styles.rowsStack}>
            {model.rows.map((row) => (
              <View
                key={row.id}
                style={[
                  styles.posterRow,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderRadius: tokens.radius.xs,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.rowName, { color: tokens.color.text.primary }]}
                >
                  {row.name}
                </Text>
                <Text
                  style={[
                    styles.rowVal,
                    {
                      color: row.hasPR
                        ? tokens.color.accent.ember
                        : tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {`${row.workingSetsCount}× · ${row.topSetLabel}`}
                </Text>
              </View>
            ))}
            {model.overflowLabel && (
              <Text
                style={[
                  styles.overflowText,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {model.overflowLabel}
              </Text>
            )}
          </View>
        </View>
      </View>

      {/* Unobstructed Toast Banner */}
      {toastMsg && (
        <View
          style={[
            styles.toastBanner,
            {
              backgroundColor: tokens.color.accent.emberSoft,
              borderColor: tokens.color.border.accent,
              borderRadius: tokens.radius.sm,
            },
          ]}
        >
          <Text
            style={[
              styles.toastText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.monoBold,
              },
            ]}
          >
            {toastMsg}
          </Text>
        </View>
      )}

      {/* Export Actions */}
      <View style={styles.exportRow}>
        <View style={styles.flexOne}>
          <Button
            label={exporting ? 'Rendering…' : 'Save PNG'}
            tier="primary"
            fullWidth
            disabled={exporting}
            onPress={() => void handleExport('save')}
          />
        </View>
        <View style={styles.flexOne}>
          <Button
            label="Share"
            tier="secondary"
            fullWidth
            disabled={exporting}
            onPress={() => void handleExport('share')}
          />
        </View>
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
      title="Share workout poster"
      subtitle="1080px Skia PNG export"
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
  controlsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removePhotoBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhotoText: {
    fontSize: 13,
    fontWeight: '600',
  },
  previewOuter: {
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  previewCard: {
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandMono: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  dateMono: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  posterTitle: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
  },
  statsWell: {
    flexDirection: 'row',
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  statVal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  musclesLine: {
    fontSize: 11,
    fontWeight: '600',
  },
  rowsStack: {
    gap: 5,
  },
  posterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 8,
  },
  rowName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  rowVal: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  overflowText: {
    fontSize: 11,
    paddingStart: 4,
  },
  toastBanner: {
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  toastText: {
    fontSize: 12,
    fontWeight: '700',
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
