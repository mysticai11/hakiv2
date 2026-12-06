/**
 * HAKI 2026 Monoline Icon Set (`24×24 dp` grid, `1.75 px` geometric stroke).
 *
 * Uses already-installed `react-native-svg` (zero new native dependencies).
 * Crisp geometric joins, no bubbly fills (except completed checkmarks / LEDs).
 */

import React from 'react';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

export interface HakiIconProps {
  readonly size?: number;
  readonly color: string;
  readonly strokeWidth?: number;
}

const DEFAULT_SIZE = 20;
const DEFAULT_STROKE = 1.75;

/** Today — precision calendar/instrument dial with datum indicator. */
export function TodayIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3.5"
        y="4.5"
        width="17"
        height="16"
        rx="2"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Line x1="8" y1="2.5" x2="8" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="16" y1="2.5" x2="16" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="3.5" y1="9.5" x2="20.5" y2="9.5" stroke={color} strokeWidth={strokeWidth} />
      <Rect x="10.25" y="13.25" width="3.5" height="3.5" fill={color} />
    </Svg>
  );
}

/** Train — architectural machined Olympic barbell. */
export function TrainIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="2" y1="12" x2="22" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Rect x="4.5" y="8" width="2.5" height="8" rx="0.75" stroke={color} strokeWidth={strokeWidth} />
      <Rect x="7.5" y="6.25" width="2.5" height="11.5" rx="0.75" stroke={color} strokeWidth={strokeWidth} />
      <Rect x="14" y="6.25" width="2.5" height="11.5" rx="0.75" stroke={color} strokeWidth={strokeWidth} />
      <Rect x="17" y="8" width="2.5" height="8" rx="0.75" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

/** History — precision telemetry waveform / ledger pulse. */
export function HistoryIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="4" y1="19" x2="20" y2="19" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Polyline
        points="4.5,14.5 9.5,11 13.5,13 19.5,6.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <Circle cx="19.5" cy="6.5" r="1.5" fill={color} />
    </Svg>
  );
}

export function KeypadIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="4"
        y="2.75"
        width="16"
        height="18.5"
        rx="2.5"
        stroke={color}
        strokeWidth={strokeWidth}
      />
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => (
          <Circle
            key={`${row}-${col}`}
            cx={8 + col * 4}
            cy={8 + row * 4}
            r="0.8"
            fill={color}
          />
        ))
      )}
      <Line x1="8" y1="17.5" x2="16" y2="17.5" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

/** Settings — precision milled instrument dial with 6 cardinal teeth. */
export function SettingsIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="12" cy="12" r="6.75" stroke={color} strokeWidth={strokeWidth} />
      <Line x1="12" y1="2.5" x2="12" y2="5.25" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="12" y1="18.75" x2="12" y2="21.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="2.5" y1="12" x2="5.25" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="18.75" y1="12" x2="21.5" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="5.3" y1="5.3" x2="7.2" y2="7.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="16.8" y1="16.8" x2="18.7" y2="18.7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="18.7" y1="5.3" x2="16.8" y2="7.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="7.2" y1="16.8" x2="5.3" y2="18.7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </Svg>
  );
}

/** Scale — Braun-style calibrated bodyweight scale dial. */
export function ScaleIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3.5"
        y="3.5"
        width="17"
        height="17"
        rx="2.5"
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Path
        d="M7.5 11.25 A5.5 5.5 0 0 1 16.5 11.25"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
      />
      <Line
        x1="12"
        y1="13"
        x2="14.2"
        y2="8.8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
      />
      <Circle cx="12" cy="13" r="1.1" fill={color} />
    </Svg>
  );
}

/** Pause — dual vertical machined bars. */
export function PauseIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="6.5" y="5" width="3.5" height="14" rx="0.75" stroke={color} strokeWidth={strokeWidth} />
      <Rect x="14" y="5" width="3.5" height="14" rx="0.75" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

/** Play — sharp geometric right triangle. */
export function PlayIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7.5 5.25 L18.5 12 L7.5 18.75 Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

/** Check — crisp geometric tick. */
export function CheckIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = 2.1,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="5,12.5 10,17.5 19,7.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function ChevronRightIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="9.5,6 15.5,12 9.5,18"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function ChevronLeftIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="14.5,6 8.5,12 14.5,18"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function ChevronDownIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="6,9.5 12,15.5 18,9.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function SkipForwardIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5.5 6.5 L14.5 12 L5.5 17.5 Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Line x1="18" y1="6" x2="18" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </Svg>
  );
}

export function PlusIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="5" x2="12" y2="19" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </Svg>
  );
}

export function MoreIcon({
  size = DEFAULT_SIZE,
  color,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="6" cy="12" r="1.4" fill={color} />
      <Circle cx="12" cy="12" r="1.4" fill={color} />
      <Circle cx="18" cy="12" r="1.4" fill={color} />
    </Svg>
  );
}

export function CalendarIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3.5" y="5" width="17" height="15.5" rx="2" stroke={color} strokeWidth={strokeWidth} />
      <Line x1="8" y1="2.5" x2="8" y2="6.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="16" y1="2.5" x2="16" y2="6.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="3.5" y1="10" x2="20.5" y2="10" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

/** Trophy / PR — architectural pedestal cup (minimal, non-cartoon). */
export function TrophyIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 4.5 H17 V10.5 A5 5 0 0 1 7 10.5 Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Path d="M7 6.5 H4.25 V9.25 A2.75 2.75 0 0 0 7 12" stroke={color} strokeWidth={strokeWidth} />
      <Path d="M17 6.5 H19.75 V9.25 A2.75 2.75 0 0 1 17 12" stroke={color} strokeWidth={strokeWidth} />
      <Line x1="12" y1="15.5" x2="12" y2="19.5" stroke={color} strokeWidth={strokeWidth} />
      <Line x1="8" y1="19.5" x2="16" y2="19.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </Svg>
  );
}

/** Layers — exercise library / program stacks. */
export function LayersIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 4 L20.5 8.5 L12 13 L3.5 8.5 Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Polyline
        points="3.5,12.5 12,17 20.5,12.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Polyline
        points="3.5,16.5 12,21 20.5,16.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function TrashIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="4" y1="6.5" x2="20" y2="6.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Path d="M9 6.5 V4.25 H15 V6.5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="miter" />
      <Path d="M6.5 6.5 L7.5 19.75 H16.5 L17.5 6.5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="miter" />
      <Line x1="10.25" y1="10.5" x2="10.25" y2="16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="13.75" y1="10.5" x2="13.75" y2="16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </Svg>
  );
}

export function ShareIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="14.5" x2="12" y2="4.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Polyline
        points="8,8.5 12,4.5 16,8.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <Path
        d="M5 13.5 V19.5 H19 V13.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function XIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="6" y1="6" x2="18" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="18" y1="6" x2="6" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </Svg>
  );
}

export function BackspaceIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9.2 6 H19.5 V18 H9.2 L4 12 Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Line x1="12" y1="9.5" x2="16.5" y2="14.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1="16.5" y1="9.5" x2="12" y2="14.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </Svg>
  );
}

export function ChevronUpIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="6,14.5 12,8.5 18,14.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function CameraIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 8.5 H7.2 L8.8 6 H15.2 L16.8 8.5 H20 V18.5 H4 Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Circle cx="12" cy="13.25" r="3" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function CopyIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="8.5" y="8.5" width="11" height="11" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M15.5 8.5 V5.5 H5.5 V15.5 H8.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function ArrowRightIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="4.5" y1="12" x2="18.5" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Polyline
        points="13.5,7 18.5,12 13.5,17"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

export function EditIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15.5 5.5 L18.5 8.5 L8 19 H5 V16 L15.5 5.5 Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
      />
      <Line x1="13" y1="8" x2="16" y2="11" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function CoachInfoIcon({
  size = DEFAULT_SIZE,
  color,
  strokeWidth = DEFAULT_STROKE,
}: HakiIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth={strokeWidth} />
      <Line x1="12" y1="11" x2="12" y2="16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Circle cx="12" cy="8" r="1" fill={color} />
    </Svg>
  );
}
