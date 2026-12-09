import React, { useMemo } from 'react';
import type { ViewStyle } from 'react-native';
import { Rail } from '../motion';
import { concentricRadius, useTheme } from '../theme';

export interface SlidingTrackOption {
  readonly value: string;
  readonly label: string;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

export interface SlidingTrackSelectorProps {
  readonly options: readonly SlidingTrackOption[];
  readonly selectedValue: string;
  readonly onChange: (value: string) => void;
  /** `'raised'` lifts an L2 top-bevel hardware thumb (default reference style); `'accent'` uses high-contrast ivory/ink thumb. */
  readonly variant?: 'accent' | 'raised';
  readonly minHeight?: number;
  readonly style?: ViewStyle;
  readonly testID?: string;
  /** Optional callback receiving screen tap coordinates (useful for GPU radial ThemeWipeOverlay). */
  readonly onPressOrigin?: (originX: number, originY: number, value: string) => void;
}

const TRACK_INSET = 4;
const TRACK_OUTER_RADIUS = 16;

/**
 * Themed segmented control backed directly by `src/motion/Rail`:
 * - Concentric recessed L3 track (`radius 16, pad 4`) + solid L2 thumb (`radius 12`).
 * - Single `Animated.Text` per segment with continuous `interpolateColor` (zero double-vision ghosting).
 * - Scroll-safe horizontal pan locking, hyperbolic edge resistance, velocity-projected snap, and `startTransition` commit.
 */
export function SlidingTrackSelector({
  options,
  selectedValue,
  onChange,
  variant = 'raised',
  minHeight,
  style,
  testID,
  onPressOrigin,
}: SlidingTrackSelectorProps): React.JSX.Element {
  const { palette, fonts, typeScale, targets } = useTheme();

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === selectedValue)
  );

  const items = useMemo(() => options.map((o) => o.label), [options]);
  const itemTestIDs = useMemo(() => options.map((o) => o.testID), [options]);
  const itemAccessibilityLabels = useMemo(
    () => options.map((o) => o.accessibilityLabel ?? o.label),
    [options]
  );

  const isAccent = variant === 'accent';
  const thumbBg = isAccent ? palette.ctaFill : palette.surfaceElevated;
  const thumbBorder = isAccent ? palette.accentBorder : palette.hairlineStrong;
  const activeTextColor = isAccent ? palette.ctaInk : palette.inkPrimary;
  const resolvedHeight = Math.max(targets.stepper, minHeight ?? targets.stepper);

  return (
    <Rail
      testID={testID}
      items={items}
      itemTestIDs={itemTestIDs}
      itemAccessibilityLabels={itemAccessibilityLabels}
      index={selectedIndex}
      height={resolvedHeight}
      pad={TRACK_INSET}
      radius={concentricRadius(TRACK_OUTER_RADIUS, TRACK_INSET)}
      trackColor={palette.well}
      trackBorderColor={palette.wellBorder}
      thumbColor={thumbBg}
      thumbBorderColor={thumbBorder}
      thumbTopRimColor={palette.bevelTop}
      textColor={palette.inkTertiary}
      thumbTextColor={activeTextColor}
      labelStyle={{
        fontFamily: fonts.sansSemiBold,
        fontSize: typeScale.meta.fontSize,
      }}
      style={style}
      onChange={(nextIdx) => {
        const target = options[nextIdx];
        if (target && target.value !== selectedValue) {
          onChange(target.value);
        }
      }}
      onPressOrigin={
        onPressOrigin
          ? (ox, oy, nextIdx) => {
              const target = options[nextIdx];
              if (target) onPressOrigin(ox, oy, target.value);
            }
          : undefined
      }
    />
  );
}
