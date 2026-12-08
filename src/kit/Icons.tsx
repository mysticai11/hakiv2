import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export interface LineIconProps {
  readonly size?: number;
  readonly color: string;
}

/** Unified 1.5 px round-cap SVG line icon set (`C9`). */

export function ChevronIcon({
  size = 16,
  color,
  direction = 'right',
}: LineIconProps & { readonly direction?: 'left' | 'right' }): React.JSX.Element {
  const d = direction === 'left' ? 'M10.5 3.5L5.5 9L10.5 14.5' : 'M6.5 3.5L11.5 9L6.5 14.5';
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Path d={d} stroke={color} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function TrainIcon({
  size = 18,
  color,
  focused = false,
  accentColor,
}: LineIconProps & { readonly focused?: boolean; readonly accentColor?: string }): React.JSX.Element {
  const stroke = focused && accentColor ? accentColor : color;
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Path d="M5 9H13" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
      <Rect x="2.5" y="5.5" width="2.5" height="7" rx="1" stroke={color} strokeWidth="1.5" />
      <Rect x="13" y="5.5" width="2.5" height="7" rx="1" stroke={color} strokeWidth="1.5" />
      <Path d="M1.2 7.2V10.8M16.8 7.2V10.8" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
  );
}

export function ProgramsIcon({ size = 18, color }: LineIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Rect x="2.8" y="3.5" width="12.4" height="11" rx="2.2" stroke={color} strokeWidth="1.5" />
      <Path d="M6 8.2H12M6 11.4H9.6" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </Svg>
  );
}

export function HistoryIcon({ size = 18, color }: LineIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Path
        d="M2.8 12.6L6.6 8.8L9.8 11.4L15.2 5.4"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="15.2" cy="5.4" r="1.4" fill={color} />
    </Svg>
  );
}

export function SettingsIcon({ size = 18, color }: LineIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Path d="M3 5.5H15M3 12.5H15" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <Circle cx="6.5" cy="5.5" r="2" fill={color} />
      <Circle cx="11.5" cy="12.5" r="2" fill={color} />
    </Svg>
  );
}

export function ScaleIcon({ size = 14, color }: LineIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Rect x="3" y="3" width="12" height="12" rx="3" stroke={color} strokeWidth="1.5" />
      <Path d="M6.2 8.2C7 6.8 11 6.8 11.8 8.2" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
      <Path d="M9 9.5L10.4 7.2" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
  );
}

export function LockIcon({ size = 16, color }: LineIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Rect x="3.8" y="8.2" width="10.4" height="7" rx="2" stroke={color} strokeWidth="1.5" />
      <Path d="M6 8.2V5.8C6 4.1 7.3 2.8 9 2.8C10.7 2.8 12 4.1 12 5.8V8.2" stroke={color} strokeWidth="1.5" />
    </Svg>
  );
}

export function DragHandleIcon({ size = 18, color }: LineIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Circle cx="6.5" cy="4.5" r="1.3" fill={color} />
      <Circle cx="11.5" cy="4.5" r="1.3" fill={color} />
      <Circle cx="6.5" cy="9" r="1.3" fill={color} />
      <Circle cx="11.5" cy="9" r="1.3" fill={color} />
      <Circle cx="6.5" cy="13.5" r="1.3" fill={color} />
      <Circle cx="11.5" cy="13.5" r="1.3" fill={color} />
    </Svg>
  );
}

export function MoreDotsIcon({ size = 18, color }: LineIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Circle cx="4" cy="9" r="1.4" fill={color} />
      <Circle cx="9" cy="9" r="1.4" fill={color} />
      <Circle cx="14" cy="9" r="1.4" fill={color} />
    </Svg>
  );
}
