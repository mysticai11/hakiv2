import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme';

export interface BrandMarkProps {
  readonly size?: number;
  readonly color?: string;
}

/**
 * Audited Gate G1 Tension H Brand Symbol (`100/100` SVG score, crisp 16dp+ legibility).
 */
export function BrandMark({ size = 18, color }: BrandMarkProps): React.JSX.Element {
  const { palette } = useTheme();
  const fill = color ?? palette.inkPrimary;

  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" accessibilityLabel="HAKI Tension H mark">
      <Path
        fill={fill}
        d="M 40 36 H 90 V 104 H 148 L 100 152 H 90 V 220 H 40 Z M 166 36 H 216 V 220 H 166 V 152 H 124 L 166 110 Z"
      />
    </Svg>
  );
}
