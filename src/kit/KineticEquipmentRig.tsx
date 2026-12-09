import React, { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Pattern,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  RIG_VISUAL_CAPS,
  solveEquipmentRig,
  type EquipmentRigSolution,
  type RigExerciseInput,
  type RigSleeveDisk,
} from '../domain/equipmentRig';
import type { WeightUnit } from '../domain/types';
import { haptic } from '../motion';
import { playRigSound } from '../native/audio';
import {
  getEquipmentRigPalette,
  getRigBandColor,
  useTheme,
  type EquipmentRigPalette,
} from '../theme';
import { WidgetErrorBoundary } from './WidgetErrorBoundary';

export interface KineticEquipmentRigProps {
  readonly exercise: RigExerciseInput;
  readonly weightKg: number | null | undefined;
  readonly unit: WeightUnit;
  /** Increment on Log Set commit to trigger coupled mechanical recoil / lift / clink. */
  readonly impulseKey?: number;
  /** Compact height override for tight viewports. */
  readonly compact?: boolean;
}

interface Spring1D {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

function stepSpring(s: Spring1D, dt: number): boolean {
  const force = (s.t - s.x) * s.k - s.v * s.c;
  s.v += force * dt;
  s.x += s.v * dt;
  if (Math.abs(s.t - s.x) < 0.015 && Math.abs(s.v) < 0.05) {
    s.x = s.t;
    s.v = 0;
    return false;
  }
  return true;
}

function clampRigValue(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function fmtRigNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
}

interface SubRigProps {
  readonly solution: EquipmentRigSolution;
  readonly rigPalette: EquipmentRigPalette;
  readonly isDark: boolean;
  readonly uid: string;
  readonly reduced: boolean;
  readonly impulseKey: number;
}

/* ============================================================================
 * 1. OLYMPIC & SPECIALTY BARBELL — Coupled Sleeve-to-Shaft Impact Physics
 * ============================================================================ */
function BarbellCoupledRigSvg({
  solution,
  rigPalette,
  isDark,
  uid,
  reduced,
  impulseKey,
}: SubRigProps): React.JSX.Element {
  const variant = solution.classification.barVariant ?? 'olympic';
  const disks = solution.visualSleeveDisks;
  const totalThickness = disks.reduce((acc, d) => acc + d.thickness + 1.4, 0);
  const targetCollarX = clampRigValue(totalThickness, 0, RIG_VISUAL_CAPS.maxSleeveStackWidthPx);
  const targetSag = clampRigValue(solution.staticSagPx, 0, RIG_VISUAL_CAPS.maxStaticSagPx);

  const [frame, setFrame] = useState({
    sag: targetSag,
    whip: 0,
    collarX: targetCollarX,
    incomingX: 0,
    incomingY: 0,
    incomingBounce: 0,
    ejectProgress: 1,
  });

  const prevCountRef = useRef(disks.length);
  const prevWeightRef = useRef(solution.displayWeight);
  const prevImpulseRef = useRef(impulseKey);
  const ejectDiskRef = useRef<RigSleeveDisk | null>(null);
  const ejectStartXRef = useRef(targetCollarX);
  const hasImpactedRef = useRef(true);
  const incomingMassKgRef = useRef(20);
  const targetCollarXRef = useRef(targetCollarX);
  targetCollarXRef.current = targetCollarX;
  const rafRef = useRef<number | null>(null);

  const springsRef = useRef({
    sag: { x: targetSag, v: 0, t: targetSag, k: 180, c: 19 } as Spring1D,
    whip: { x: 0, v: 0, t: 0, k: 245, c: 12.5 } as Spring1D,
    collarX: { x: targetCollarX, v: 0, t: targetCollarX, k: 260, c: 22 } as Spring1D,
    incomingX: { x: 0, v: 0, t: 0, k: 285, c: 22 } as Spring1D,
    incomingBounce: { x: 0, v: 0, t: 0, k: 420, c: 24 } as Spring1D,
    ejectProgress: { x: 1, v: 0, t: 1, k: 210, c: 22 } as Spring1D,
  });

  const weightKgRef = useRef(solution.weightKg);
  weightKgRef.current = solution.weightKg;
  const disksRef = useRef(disks);
  disksRef.current = disks;

  const startLoop = useCallback(() => {
    if (reduced) {
      const s = springsRef.current;
      s.sag.x = s.sag.t;
      s.whip.x = 0;
      s.whip.v = 0;
      s.collarX.x = s.collarX.t;
      s.incomingX.x = 0;
      s.incomingBounce.x = 0;
      s.ejectProgress.x = 1;
      setFrame({
        sag: s.sag.t,
        whip: 0,
        collarX: s.collarX.t,
        incomingX: 0,
        incomingY: 0,
        incomingBounce: 0,
        ejectProgress: 1,
      });
      return;
    }
    if (rafRef.current !== null) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(0.032, Math.max(0.008, (now - last) / 1000));
      last = now;
      const s = springsRef.current;
      let active = false;
      active = stepSpring(s.sag, dt) || active;
      active = stepSpring(s.collarX, dt) || active;
      active = stepSpring(s.incomingX, dt) || active;
      active = stepSpring(s.incomingBounce, dt) || active;
      active = stepSpring(s.ejectProgress, dt) || active;

      // Coupled collision detection: incoming plate hits flange/inner stack at offsetX <= 1.2
      if (!hasImpactedRef.current && s.incomingX.x <= 1.2) {
        hasImpactedRef.current = true;
        s.incomingX.x = 0;
        s.incomingX.v = 0;
        s.incomingBounce.v = 48;
        const mKg = incomingMassKgRef.current;
        s.whip.v += Math.min(96, mKg * 4.2);
        s.collarX.t = targetCollarXRef.current;
        playRigSound('plate_clank', mKg);
        haptic.tick();
      }
      active = stepSpring(s.whip, dt) || active;

      const rawIncomingX = Math.max(0, s.incomingX.x);
      const frac = Math.min(1, rawIncomingX / 66);
      const incomingY = -10 * frac * frac;

      setFrame({
        sag: clampRigValue(s.sag.x, -1, RIG_VISUAL_CAPS.maxStaticSagPx + 3),
        whip: clampRigValue(s.whip.x, -6, 8),
        collarX: clampRigValue(s.collarX.x, 0, RIG_VISUAL_CAPS.maxSleeveStackWidthPx + 14),
        incomingX: clampRigValue(rawIncomingX, 0, 68),
        incomingY,
        incomingBounce: clampRigValue(s.incomingBounce.x, 0, RIG_VISUAL_CAPS.maxPlateBouncePx),
        ejectProgress: clampRigValue(s.ejectProgress.x, 0, 1),
      });
      if (active) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [reduced]);

  useEffect(() => {
    const s = springsRef.current;
    s.sag.t = targetSag;
    const prevW = prevWeightRef.current;
    const curW = solution.displayWeight;
    const prevCount = prevCountRef.current;
    const curDisks = disksRef.current;

    if (prevW !== curW && prevW !== null && curW !== null) {
      if (curW > prevW) {
        incomingMassKgRef.current = Math.max(2.5, Math.min(25, (curW - prevW) / 2));
        hasImpactedRef.current = false;
        s.incomingX.x = 46;
        s.incomingX.v = -175;
        s.incomingX.t = 0;
        s.collarX.t = Math.min(RIG_VISUAL_CAPS.maxSleeveStackWidthPx + 10, targetCollarX + 12);
      } else if (curW < prevW && prevCount > curDisks.length) {
        ejectDiskRef.current = curDisks[curDisks.length - 1] ?? {
          id: 'eject',
          weight: 20,
          stampLabel: '20',
          band: 'blue',
          heightRatio: 0.9,
          thickness: 8,
        };
        ejectStartXRef.current = targetCollarX;
        s.collarX.t = targetCollarX;
        s.ejectProgress.x = 0;
        s.ejectProgress.t = 1;
        s.whip.v -= 24;
        haptic.tick();
      } else {
        s.collarX.t = targetCollarX;
      }
    } else {
      s.collarX.t = targetCollarX;
    }
    prevWeightRef.current = curW;
    prevCountRef.current = curDisks.length;
    startLoop();
  }, [targetSag, targetCollarX, solution.displayWeight, disks.length, startLoop]);

  useEffect(() => {
    if (impulseKey !== prevImpulseRef.current) {
      prevImpulseRef.current = impulseKey;
      springsRef.current.whip.v += 54;
      playRigSound('plate_clank', weightKgRef.current ?? 60);
      startLoop();
    }
  }, [impulseKey, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const barY = 48;
  const totalSag = frame.sag + frame.whip;

  const renderSleeve = (side: 'left' | 'right') => {
    const dir = side === 'right' ? 1 : -1;
    const shoulderX = side === 'right' ? 260 : 100;
    let cursor = 4;

    return (
      <G key={side} transform={`translate(${shoulderX} ${barY})`}>
        <Rect
          x={dir === 1 ? 0 : -4}
          y={-6.5}
          width={4}
          height={13}
          rx={1}
          fill={`url(#${uid}-steel-v)`}
          stroke={rigPalette.ironEdge}
          strokeWidth={0.6}
        />
        <Rect
          x={dir === 1 ? 4 : -84}
          y={-3.6}
          width={80}
          height={7.2}
          rx={1.5}
          fill={`url(#${uid}-steel-v)`}
        />
        {disks.map((disk, idx) => {
          const isOuter = idx === disks.length - 1;
          const slide = isOuter ? frame.incomingX + frame.incomingBounce : 0;
          const liftY = isOuter ? frame.incomingY : 0;
          const h = Math.round(28 + disk.heightRatio * 46);
          const halfH = h / 2;
          const xStart = cursor + slide;
          cursor += disk.thickness + 1.4;
          const drawX = dir === 1 ? xStart : -(xStart + disk.thickness);
          const bandColor = getRigBandColor(disk.band, isDark);

          return (
            <G key={`${side}-${disk.id}`} transform={liftY !== 0 ? `translate(0 ${liftY})` : undefined}>
              <Rect
                x={drawX}
                y={-halfH}
                width={disk.thickness}
                height={h}
                rx={1.8}
                fill={`url(#${uid}-iron-v)`}
                stroke={rigPalette.ironEdge}
                strokeWidth={0.7}
              />
              <Rect
                x={drawX + 0.8}
                y={-halfH + 2.5}
                width={Math.max(1.2, disk.thickness - 1.6)}
                height={2.2}
                rx={0.6}
                fill={bandColor}
                opacity={0.92}
              />
              <Line
                x1={drawX + 1.2}
                y1={-halfH + 1}
                x2={drawX + disk.thickness - 1.2}
                y2={-halfH + 1}
                stroke={rigPalette.ironHighlight}
                strokeWidth={1.1}
              />
              {disk.stampLabel && disk.thickness >= 6.2 ? (
                <SvgText
                  x={drawX + disk.thickness / 2}
                  y={3}
                  textAnchor="middle"
                  fill={rigPalette.plateText}
                  fontSize="5.8"
                  fontWeight="700"
                  opacity={0.9}
                >
                  {disk.stampLabel}
                </SvgText>
              ) : null}
            </G>
          );
        })}

        {ejectDiskRef.current && frame.ejectProgress < 0.98
          ? (() => {
              const d = ejectDiskRef.current!;
              const h = Math.round(28 + d.heightRatio * 46);
              const halfH = h / 2;
              const slide = frame.ejectProgress * 70;
              const droop = frame.ejectProgress * frame.ejectProgress * 8;
              const op = Math.max(0, 1 - frame.ejectProgress * 1.15);
              const base = ejectStartXRef.current + 4 + slide;
              const drawX = dir === 1 ? base : -(base + d.thickness);
              return (
                <Rect
                  x={drawX}
                  y={-halfH + droop}
                  width={d.thickness}
                  height={h}
                  rx={1.8}
                  fill={`url(#${uid}-iron-v)`}
                  stroke={rigPalette.ironEdge}
                  strokeWidth={0.7}
                  opacity={op}
                />
              );
            })()
          : null}

        {disks.length > 0 ? (
          <G>
            <Rect
              x={dir === 1 ? 4 + frame.collarX + 1 : -(4 + frame.collarX + 6.5)}
              y={-8.5}
              width={5.5}
              height={17}
              rx={1.5}
              fill={`url(#${uid}-brass-v)`}
              stroke={rigPalette.ironEdge}
              strokeWidth={0.6}
            />
            <Rect
              x={dir === 1 ? 4 + frame.collarX + 2.5 : -(4 + frame.collarX + 4.5)}
              y={-12.5}
              width={2.2}
              height={4.5}
              rx={0.8}
              fill={rigPalette.brassLight}
            />
          </G>
        ) : null}
      </G>
    );
  };

  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 96">
      <Defs>
        <LinearGradient id={`${uid}-steel-v`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.steelLight} />
          <Stop offset="48%" stopColor={rigPalette.steelMid} />
          <Stop offset="100%" stopColor={rigPalette.steelDark} />
        </LinearGradient>
        <LinearGradient id={`${uid}-iron-v`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.ironTop} />
          <Stop offset="42%" stopColor={rigPalette.ironBody} />
          <Stop offset="100%" stopColor={rigPalette.ironDeep} />
        </LinearGradient>
        <LinearGradient id={`${uid}-brass-v`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.brassLight} />
          <Stop offset="100%" stopColor={rigPalette.brassDark} />
        </LinearGradient>
        <Pattern id={`${uid}-knurl`} width="4" height="4" patternUnits="userSpaceOnUse">
          <Path d="M0 0 L4 4 M4 0 L0 4" stroke={rigPalette.knurlStroke} strokeWidth="0.7" />
        </Pattern>
      </Defs>

      <Line x1={22} y1={88} x2={338} y2={88} stroke={rigPalette.datumLine} strokeWidth={1} />

      {variant === 'smith' ? (
        <G opacity={0.62}>
          <Rect x={88} y={6} width={3.2} height={82} rx={1} fill={`url(#${uid}-steel-v)`} />
          <Rect x={268.8} y={6} width={3.2} height={82} rx={1} fill={`url(#${uid}-steel-v)`} />
        </G>
      ) : null}

      {variant === 'ez_bar' ? (
        <Path
          d={`M100 ${barY} L124 ${barY} L142 ${barY - 7 + totalSag * 0.5} L164 ${barY + 3 + totalSag} L196 ${barY + 3 + totalSag} L218 ${barY - 7 + totalSag * 0.5} L236 ${barY} L260 ${barY}`}
          fill="none"
          stroke={`url(#${uid}-steel-v)`}
          strokeWidth={5.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : variant === 'trap_bar' ? (
        <G>
          <Path
            d={`M100 ${barY} L134 ${barY - 12 + totalSag * 0.4} L226 ${barY - 12 + totalSag * 0.4} L260 ${barY} L226 ${barY + 12 + totalSag * 0.7} L134 ${barY + 12 + totalSag * 0.7} Z`}
            fill="none"
            stroke={`url(#${uid}-steel-v)`}
            strokeWidth={4.6}
            strokeLinejoin="round"
          />
          <Line x1={150} y1={barY - 16} x2={150} y2={barY - 8} stroke={rigPalette.brassLight} strokeWidth={2.5} />
          <Line x1={210} y1={barY - 16} x2={210} y2={barY - 8} stroke={rigPalette.brassLight} strokeWidth={2.5} />
        </G>
      ) : (
        <G>
          <Path
            d={`M100 ${barY} Q180 ${barY + totalSag} 260 ${barY}`}
            fill="none"
            stroke={`url(#${uid}-steel-v)`}
            strokeWidth={5.4}
            strokeLinecap="round"
          />
          <Path
            d={`M114 ${barY + totalSag * 0.25} Q142 ${barY + totalSag * 0.72} 166 ${barY + totalSag * 0.92}`}
            fill="none"
            stroke={`url(#${uid}-knurl)`}
            strokeWidth={5.2}
          />
          <Path
            d={`M194 ${barY + totalSag * 0.92} Q218 ${barY + totalSag * 0.72} 246 ${barY + totalSag * 0.25}`}
            fill="none"
            stroke={`url(#${uid}-knurl)`}
            strokeWidth={5.2}
          />
          <Circle cx={180} cy={barY + totalSag * 0.5} r={1.4} fill={rigPalette.brassLight} opacity={0.75} />
        </G>
      )}

      {renderSleeve('left')}
      {renderSleeve('right')}
    </Svg>
  );
}

/* ============================================================================
 * 2. SELECTORIZED CABLE STACK — Zoomed 6-Plate Window + 3-Phase T-Pin + Pulley
 * ============================================================================ */
function CableStackCoupledRigSvg({
  solution,
  rigPalette,
  uid,
  reduced,
  impulseKey,
}: SubRigProps): React.JSX.Element {
  const slots = solution.stackWindowSlots;
  const activeIdxInWindow = Math.max(
    0,
    slots.findIndex((s) => s.isPinned)
  );
  const platePitch = 14.4;
  const stackTopY = 20;
  const targetPinY =
    solution.stackSlotIndex > 0
      ? stackTopY + activeIdxInWindow * platePitch + 6.3
      : stackTopY + 6.3;

  const [frame, setFrame] = useState({
    pinX: 0,
    pinY: targetPinY,
    pulleyDeg: solution.stackSlotIndex * 36,
    adderY: solution.hasMicroAdder ? 0 : -20,
    adderOpacity: solution.hasMicroAdder ? 1 : 0,
    liftY: 0,
  });

  const phaseRef = useRef<'idle' | 'extract' | 'glide' | 'engage'>('idle');
  const phaseTimerRef = useRef(0);
  const prevSlotRef = useRef(solution.stackSlotIndex);
  const prevAdderRef = useRef(solution.hasMicroAdder);
  const prevImpulseRef = useRef(impulseKey);
  const rafRef = useRef<number | null>(null);

  const springsRef = useRef({
    pinX: { x: 0, v: 0, t: 0, k: 420, c: 28 } as Spring1D,
    pinY: { x: targetPinY, v: 0, t: targetPinY, k: 295, c: 24 } as Spring1D,
    pulleyDeg: { x: solution.stackSlotIndex * 36, v: 0, t: solution.stackSlotIndex * 36, k: 180, c: 19 } as Spring1D,
    adderY: { x: solution.hasMicroAdder ? 0 : -20, v: 0, t: solution.hasMicroAdder ? 0 : -20, k: 280, c: 22 } as Spring1D,
    liftY: { x: 0, v: 0, t: 0, k: 190, c: 17 } as Spring1D,
  });

  const weightKgRef = useRef(solution.weightKg);
  weightKgRef.current = solution.weightKg;
  const hasMicroAdderRef = useRef(solution.hasMicroAdder);
  hasMicroAdderRef.current = solution.hasMicroAdder;

  const startLoop = useCallback(() => {
    if (reduced) {
      const s = springsRef.current;
      phaseRef.current = 'idle';
      s.pinX.x = 0;
      s.pinY.x = s.pinY.t;
      s.pulleyDeg.x = s.pulleyDeg.t;
      s.adderY.x = s.adderY.t;
      s.liftY.x = 0;
      setFrame({
        pinX: 0,
        pinY: s.pinY.t,
        pulleyDeg: s.pulleyDeg.t,
        adderY: s.adderY.t,
        adderOpacity: hasMicroAdderRef.current ? 1 : 0,
        liftY: 0,
      });
      return;
    }
    if (rafRef.current !== null) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(0.032, Math.max(0.008, (now - last) / 1000));
      last = now;
      const s = springsRef.current;
      let active = false;

      if (phaseRef.current === 'extract') {
        phaseTimerRef.current += dt;
        s.pinX.t = 12;
        if (phaseTimerRef.current > 0.065) {
          phaseRef.current = 'glide';
          phaseTimerRef.current = 0;
        }
        active = true;
      } else if (phaseRef.current === 'glide') {
        phaseTimerRef.current += dt;
        if (Math.abs(s.pinY.t - s.pinY.x) < 1.8 || phaseTimerRef.current > 0.16) {
          phaseRef.current = 'engage';
          phaseTimerRef.current = 0;
          s.pinX.t = 0;
        }
        active = true;
      } else if (phaseRef.current === 'engage') {
        if (Math.abs(s.pinX.x) < 0.35) {
          phaseRef.current = 'idle';
        }
      }

      active = stepSpring(s.pinX, dt) || active;
      active = stepSpring(s.pinY, dt) || active;
      active = stepSpring(s.pulleyDeg, dt) || active;
      active = stepSpring(s.adderY, dt) || active;
      active = stepSpring(s.liftY, dt) || active;

      setFrame({
        pinX: clampRigValue(s.pinX.x, 0, 16),
        pinY: clampRigValue(s.pinY.x, 18, 94),
        pulleyDeg: s.pulleyDeg.x,
        adderY: clampRigValue(s.adderY.x, -22, 2),
        adderOpacity: clampRigValue(1 + s.adderY.x / 18, 0, 1),
        liftY: clampRigValue(s.liftY.x, -9, 2),
      });

      if (active) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [reduced]);

  useEffect(() => {
    const s = springsRef.current;
    s.pinY.t = targetPinY;
    s.pulleyDeg.t = solution.stackSlotIndex * 36;
    if (prevSlotRef.current !== solution.stackSlotIndex) {
      phaseRef.current = 'extract';
      phaseTimerRef.current = 0;
      playRigSound('pin_clack', weightKgRef.current ?? 30);
    }
    prevSlotRef.current = solution.stackSlotIndex;
    startLoop();
  }, [targetPinY, solution.stackSlotIndex, startLoop]);

  useEffect(() => {
    const s = springsRef.current;
    s.adderY.t = solution.hasMicroAdder ? 0 : -20;
    if (prevAdderRef.current !== solution.hasMicroAdder) {
      playRigSound('pin_clack', weightKgRef.current ?? 30);
    }
    prevAdderRef.current = solution.hasMicroAdder;
    startLoop();
  }, [solution.hasMicroAdder, startLoop]);

  useEffect(() => {
    if (impulseKey !== prevImpulseRef.current) {
      prevImpulseRef.current = impulseKey;
      springsRef.current.liftY.v = -95;
      springsRef.current.pulleyDeg.v += 240;
      playRigSound('pin_clack', weightKgRef.current ?? 40);
      startLoop();
    }
  }, [impulseKey, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const pulleyCx = 180;
  const pulleyCy = 10;
  const stackW = 148;
  const stackX = pulleyCx - stackW / 2;
  const plateH = 12.6;

  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 96">
      <Defs>
        <LinearGradient id={`${uid}-csteel`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0%" stopColor={rigPalette.steelDark} />
          <Stop offset="50%" stopColor={rigPalette.steelLight} />
          <Stop offset="100%" stopColor={rigPalette.steelDark} />
        </LinearGradient>
        <LinearGradient id={`${uid}-cplate-active`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.ironTop} />
          <Stop offset="52%" stopColor={rigPalette.ironBody} />
          <Stop offset="100%" stopColor={rigPalette.ironDeep} />
        </LinearGradient>
        <LinearGradient id={`${uid}-cbrass`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.brassLight} />
          <Stop offset="100%" stopColor={rigPalette.brassDark} />
        </LinearGradient>
        <LinearGradient id={`${uid}-cpin`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.pinLight} />
          <Stop offset="100%" stopColor={rigPalette.pinDark} />
        </LinearGradient>
        <ClipPath id={`${uid}-stack-win`}>
          <Rect x={68} y={13} width={224} height={80} rx={4} />
        </ClipPath>
      </Defs>

      <Rect x={stackX - 10} y={8} width={3.6} height={84} rx={1.4} fill={`url(#${uid}-csteel)`} opacity={0.75} />
      <Rect x={stackX + stackW + 6.4} y={8} width={3.6} height={84} rx={1.4} fill={`url(#${uid}-csteel)`} opacity={0.75} />

      <G transform={`translate(${pulleyCx} ${pulleyCy}) rotate(${frame.pulleyDeg})`}>
        <Circle r={8} fill={rigPalette.ironBody} stroke={rigPalette.steelMid} strokeWidth={1.6} />
        <Line x1={-6} y1={0} x2={6} y2={0} stroke={rigPalette.steelLight} strokeWidth={1.1} />
        <Line x1={0} y1={-6} x2={0} y2={6} stroke={rigPalette.steelLight} strokeWidth={1.1} />
        <Circle r={2.1} fill={rigPalette.brassLight} />
      </G>

      <Line
        x1={pulleyCx}
        y1={pulleyCy + 8}
        x2={pulleyCx}
        y2={Math.max(16, stackTopY + frame.liftY)}
        stroke={rigPalette.steelLight}
        strokeWidth={1.8}
        strokeDasharray="2.5 1.2"
      />

      <G clipPath={`url(#${uid}-stack-win)`}>
        <Rect x={pulleyCx - 3} y={16} width={6} height={76} fill={rigPalette.steelDark} opacity={0.45} />

        {frame.adderOpacity > 0.02 ? (
          <G transform={`translate(0 ${frame.liftY + frame.adderY})`} opacity={frame.adderOpacity}>
            <Rect
              x={pulleyCx - 26}
              y={stackTopY - 6.5}
              width={52}
              height={5.6}
              rx={1.5}
              fill={`url(#${uid}-cbrass)`}
              stroke={rigPalette.ironEdge}
              strokeWidth={0.6}
            />
            <SvgText
              x={pulleyCx}
              y={stackTopY - 2.3}
              textAnchor="middle"
              fill={rigPalette.adderInk}
              fontSize="4.6"
              fontWeight="700"
            >
              +{fmtRigNum(solution.microAdderDisplay)} {solution.unit}
            </SvgText>
          </G>
        ) : null}

        {slots.map((slot, idx) => {
          const baseY = stackTopY + idx * platePitch;
          const dy = slot.isActiveUpper ? frame.liftY : 0;
          const plateOpacity = solution.isEmpty ? 0.45 : slot.isActiveUpper ? 1 : 0.44;
          return (
            <G key={slot.slotIndex} transform={`translate(0 ${dy})`} opacity={plateOpacity}>
              <Rect
                x={stackX}
                y={baseY}
                width={stackW}
                height={plateH}
                rx={2.2}
                fill={`url(#${uid}-cplate-active)`}
                stroke={slot.isPinned ? rigPalette.pinLight : rigPalette.ironEdge}
                strokeWidth={slot.isPinned ? 1.05 : 0.65}
              />
              <Line
                x1={stackX + 3}
                y1={baseY + 1}
                x2={stackX + stackW - 3}
                y2={baseY + 1}
                stroke={rigPalette.ironHighlight}
                strokeWidth={0.85}
              />
              <Circle
                cx={pulleyCx}
                cy={baseY + plateH / 2}
                r={2.1}
                fill={slot.isPinned ? rigPalette.pinLight : rigPalette.bayBg}
                stroke={rigPalette.ironEdge}
                strokeWidth={0.5}
              />
              <SvgText
                x={stackX + 12}
                y={baseY + 9.2}
                fill={slot.isActiveUpper ? rigPalette.plateText : rigPalette.mutedPlateText}
                fontSize="8.6"
                fontWeight="700"
              >
                {fmtRigNum(slot.weightDisplay)} {solution.unit}
              </SvgText>
              <SvgText
                x={stackX + stackW - 10}
                y={baseY + 9.0}
                textAnchor="end"
                fill={slot.isPinned ? rigPalette.brassLight : rigPalette.mutedPlateText}
                fontSize="7.4"
                fontWeight="600"
              >
                #{slot.slotIndex}
              </SvgText>
            </G>
          );
        })}

        {!solution.isEmpty ? (
          <G transform={`translate(${frame.pinX} ${frame.pinY + frame.liftY})`}>
            <Rect
              x={pulleyCx + 1}
              y={-1.6}
              width={stackW / 2 + 5}
              height={3.2}
              rx={1}
              fill={`url(#${uid}-csteel)`}
            />
            <Rect
              x={stackX + stackW + 4}
              y={-5.5}
              width={6.4}
              height={11}
              rx={2}
              fill={`url(#${uid}-cpin)`}
              stroke={rigPalette.ironEdge}
              strokeWidth={0.65}
            />
            <Rect
              x={stackX + stackW + 9.4}
              y={-2.5}
              width={3.6}
              height={5}
              rx={1.2}
              fill={rigPalette.pinLight}
            />
          </G>
        ) : null}
      </G>
    </Svg>
  );
}

/* ============================================================================
 * 3. PRO DUMBBELL PAIR — Continuous Parametric Mass Scaling + Center Clink
 * ============================================================================ */
function DumbbellCoupledRigSvg({
  solution,
  rigPalette,
  uid,
  reduced,
  impulseKey,
}: SubRigProps): React.JSX.Element {
  const isPair = solution.classification.isBilateralDumbbell ?? true;
  const [frame, setFrame] = useState({
    diameter: solution.dumbbellDiameterPx,
    headW: solution.dumbbellHeadWidthPx,
    liftY: 0,
    clinkX: 0,
  });

  const prevWeightRef = useRef(solution.displayWeight);
  const prevImpulseRef = useRef(impulseKey);
  const rafRef = useRef<number | null>(null);

  const springsRef = useRef({
    diameter: { x: solution.dumbbellDiameterPx, v: 0, t: solution.dumbbellDiameterPx, k: 220, c: 21 } as Spring1D,
    headW: { x: solution.dumbbellHeadWidthPx, v: 0, t: solution.dumbbellHeadWidthPx, k: 220, c: 21 } as Spring1D,
    liftY: { x: 0, v: 0, t: 0, k: 240, c: 19 } as Spring1D,
    clinkX: { x: 0, v: 0, t: 0, k: 280, c: 16 } as Spring1D,
  });

  const weightKgRef = useRef(solution.weightKg);
  weightKgRef.current = solution.weightKg;

  const startLoop = useCallback(() => {
    if (reduced) {
      const s = springsRef.current;
      s.diameter.x = s.diameter.t;
      s.headW.x = s.headW.t;
      s.liftY.x = 0;
      s.clinkX.x = 0;
      setFrame({ diameter: s.diameter.t, headW: s.headW.t, liftY: 0, clinkX: 0 });
      return;
    }
    if (rafRef.current !== null) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(0.032, Math.max(0.008, (now - last) / 1000));
      last = now;
      const s = springsRef.current;
      let active = false;
      active = stepSpring(s.diameter, dt) || active;
      active = stepSpring(s.headW, dt) || active;
      active = stepSpring(s.liftY, dt) || active;
      active = stepSpring(s.clinkX, dt) || active;
      setFrame({
        diameter: clampRigValue(s.diameter.x, RIG_VISUAL_CAPS.dumbbellMinDiameterPx, RIG_VISUAL_CAPS.dumbbellMaxDiameterPx),
        headW: clampRigValue(s.headW.x, RIG_VISUAL_CAPS.dumbbellMinHeadWidthPx, RIG_VISUAL_CAPS.dumbbellMaxHeadWidthPx),
        liftY: clampRigValue(s.liftY.x, -8, 2),
        clinkX: clampRigValue(s.clinkX.x, -4, 18),
      });
      if (active) rafRef.current = requestAnimationFrame(tick);
      else rafRef.current = null;
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [reduced]);

  useEffect(() => {
    const s = springsRef.current;
    s.diameter.t = solution.dumbbellDiameterPx;
    s.headW.t = solution.dumbbellHeadWidthPx;
    const prevW = prevWeightRef.current;
    const curW = solution.displayWeight;
    if (prevW !== curW && prevW !== null && curW !== null) {
      if (curW > prevW) {
        s.liftY.v = -65;
        playRigSound('dumbbell_thud', weightKgRef.current ?? 20);
      } else {
        haptic.tick();
      }
    }
    prevWeightRef.current = curW;
    startLoop();
  }, [solution.dumbbellDiameterPx, solution.dumbbellHeadWidthPx, solution.displayWeight, startLoop]);

  useEffect(() => {
    if (impulseKey !== prevImpulseRef.current) {
      prevImpulseRef.current = impulseKey;
      springsRef.current.clinkX.v = 115;
      springsRef.current.liftY.v = -55;
      playRigSound('dumbbell_thud', weightKgRef.current ?? 22);
      startLoop();
    }
  }, [impulseKey, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const renderBell = (cx: number, dx: number, label: string) => {
    const handleW = 44;
    const halfHandle = handleW / 2;
    const headH = frame.diameter;
    const headW = frame.headW;
    const cy = 48 + frame.liftY;
    return (
      <G key={cx} transform={`translate(${cx + dx} ${cy})`}>
        <Ellipse cx={0} cy={36 - frame.liftY} rx={handleW * 0.65 + headW} ry={3.4} fill={rigPalette.shadowFill} opacity={0.55} />
        <Rect x={-halfHandle} y={-4.4} width={handleW} height={8.8} rx={2.4} fill={`url(#${uid}-db-steel)`} />
        <Rect x={-halfHandle - headW} y={-headH / 2} width={headW} height={headH} rx={4.5} fill={`url(#${uid}-db-iron)`} stroke={rigPalette.ironEdge} strokeWidth={0.9} />
        <Rect x={halfHandle} y={-headH / 2} width={headW} height={headH} rx={4.5} fill={`url(#${uid}-db-iron)`} stroke={rigPalette.ironEdge} strokeWidth={0.9} />
        <Line x1={-halfHandle - headW + 2.5} y1={-headH / 2 + 1.5} x2={-halfHandle - 2.5} y2={-headH / 2 + 1.5} stroke={rigPalette.ironHighlight} strokeWidth={1.2} />
        <Line x1={halfHandle + 2.5} y1={-headH / 2 + 1.5} x2={halfHandle + headW - 2.5} y2={-headH / 2 + 1.5} stroke={rigPalette.ironHighlight} strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fill={rigPalette.adderInk} fontSize="6.6" fontWeight="700">
          {label}
        </SvgText>
      </G>
    );
  };

  const bellLabel = solution.isEmpty ? '—' : fmtRigNum(solution.displayWeight ?? 0);

  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 96">
      <Defs>
        <LinearGradient id={`${uid}-db-steel`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.steelLight} />
          <Stop offset="50%" stopColor={rigPalette.steelMid} />
          <Stop offset="100%" stopColor={rigPalette.steelDark} />
        </LinearGradient>
        <LinearGradient id={`${uid}-db-iron`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.ironTop} />
          <Stop offset="50%" stopColor={rigPalette.ironBody} />
          <Stop offset="100%" stopColor={rigPalette.ironDeep} />
        </LinearGradient>
      </Defs>
      <Line x1={26} y1={86} x2={334} y2={86} stroke={rigPalette.datumLine} strokeWidth={1} />
      {isPair ? (
        <G>
          {renderBell(116, frame.clinkX, bellLabel)}
          {renderBell(244, -frame.clinkX, bellLabel)}
        </G>
      ) : (
        renderBell(180, 0, bellLabel)
      )}
    </Svg>
  );
}

/* ============================================================================
 * 4. 45° PLATE-LOADED SLED — Bilateral Horns + Slide-In Recoil
 * ============================================================================ */
function PlateSledCoupledRigSvg({
  solution,
  rigPalette,
  isDark,
  uid,
  reduced,
  impulseKey,
}: SubRigProps): React.JSX.Element {
  const disks = solution.visualSleeveDisks;
  const [frame, setFrame] = useState({ slide: 0 });
  const prevWeightRef = useRef(solution.displayWeight);
  const prevImpulseRef = useRef(impulseKey);
  const rafRef = useRef<number | null>(null);
  const springRef = useRef<Spring1D>({ x: 0, v: 0, t: 0, k: 240, c: 20 });

  const weightKgRef = useRef(solution.weightKg);
  weightKgRef.current = solution.weightKg;

  const startLoop = useCallback(() => {
    if (reduced) {
      springRef.current.x = 0;
      setFrame({ slide: 0 });
      return;
    }
    if (rafRef.current !== null) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(0.032, Math.max(0.008, (now - last) / 1000));
      last = now;
      const active = stepSpring(springRef.current, dt);
      setFrame({ slide: clampRigValue(springRef.current.x, -12, 12) });
      if (active) rafRef.current = requestAnimationFrame(tick);
      else rafRef.current = null;
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [reduced]);

  useEffect(() => {
    if (prevWeightRef.current !== solution.displayWeight && prevWeightRef.current !== null) {
      springRef.current.v = (solution.displayWeight ?? 0) > prevWeightRef.current ? 82 : -52;
      playRigSound('sled_slide', weightKgRef.current ?? 80);
      startLoop();
    }
    prevWeightRef.current = solution.displayWeight;
  }, [solution.displayWeight, startLoop]);

  useEffect(() => {
    if (impulseKey !== prevImpulseRef.current) {
      prevImpulseRef.current = impulseKey;
      springRef.current.v = -110;
      playRigSound('sled_slide', weightKgRef.current ?? 100);
      startLoop();
    }
  }, [impulseKey, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 96">
      <Defs>
        <LinearGradient id={`${uid}-sl-steel`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.steelLight} />
          <Stop offset="100%" stopColor={rigPalette.steelDark} />
        </LinearGradient>
        <LinearGradient id={`${uid}-sl-iron`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.ironTop} />
          <Stop offset="100%" stopColor={rigPalette.ironDeep} />
        </LinearGradient>
      </Defs>
      <Line x1={38} y1={86} x2={322} y2={86} stroke={rigPalette.datumLine} strokeWidth={1} />
      <Line x1={74} y1={82} x2={278} y2={16} stroke={`url(#${uid}-sl-steel)`} strokeWidth={4.5} strokeLinecap="round" opacity={0.75} />
      <G transform={`translate(${frame.slide * 0.7} ${-frame.slide * 0.45})`}>
        <Path
          d="M152 60 L216 38 L224 54 L160 76 Z"
          fill={`url(#${uid}-sl-iron)`}
          stroke={rigPalette.ironEdge}
          strokeWidth={0.9}
        />
        <Rect x={116} y={48} width={128} height={6} rx={2} fill={`url(#${uid}-sl-steel)`} />
        {disks.map((disk, idx) => {
          const offset = idx * (disk.thickness + 1.4);
          const h = Math.round(24 + disk.heightRatio * 34);
          return (
            <G key={disk.id}>
              <Rect
                x={200 + offset}
                y={51 - h / 2}
                width={disk.thickness}
                height={h}
                rx={1.8}
                fill={`url(#${uid}-sl-iron)`}
                stroke={getRigBandColor(disk.band, isDark)}
                strokeWidth={1.1}
              />
              <Rect
                x={160 - offset - disk.thickness}
                y={51 - h / 2}
                width={disk.thickness}
                height={h}
                rx={1.8}
                fill={`url(#${uid}-sl-iron)`}
                stroke={getRigBandColor(disk.band, isDark)}
                strokeWidth={1.1}
              />
            </G>
          );
        })}
      </G>
    </Svg>
  );
}

/* ============================================================================
 * 5. WEIGHTED DIP BELT — Clamped ±14° Pendulum Chain + Hanging Plates
 * ============================================================================ */
function WeightedBeltCoupledRigSvg({
  solution,
  rigPalette,
  isDark,
  uid,
  reduced,
  impulseKey,
}: SubRigProps): React.JSX.Element {
  const targetStretch = clampRigValue((solution.weightKg ?? 0) * 0.14, 0, RIG_VISUAL_CAPS.beltMaxChainStretchPx);
  const [frame, setFrame] = useState({ angle: 0, stretch: targetStretch });
  const prevWeightRef = useRef(solution.displayWeight);
  const prevImpulseRef = useRef(impulseKey);
  const rafRef = useRef<number | null>(null);
  const springsRef = useRef({
    angle: { x: 0, v: 0, t: 0, k: 75, c: 5.8 } as Spring1D,
    stretch: { x: targetStretch, v: 0, t: targetStretch, k: 220, c: 18 } as Spring1D,
  });

  const weightKgRef = useRef(solution.weightKg);
  weightKgRef.current = solution.weightKg;

  const startLoop = useCallback(() => {
    if (reduced) {
      springsRef.current.angle.x = 0;
      springsRef.current.stretch.x = springsRef.current.stretch.t;
      setFrame({ angle: 0, stretch: springsRef.current.stretch.t });
      return;
    }
    if (rafRef.current !== null) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(0.032, Math.max(0.008, (now - last) / 1000));
      last = now;
      const s = springsRef.current;
      let active = false;
      active = stepSpring(s.angle, dt) || active;
      active = stepSpring(s.stretch, dt) || active;
      setFrame({
        angle: clampRigValue(s.angle.x, -RIG_VISUAL_CAPS.beltMaxPendulumDeg, RIG_VISUAL_CAPS.beltMaxPendulumDeg),
        stretch: clampRigValue(s.stretch.x, 0, RIG_VISUAL_CAPS.beltMaxChainStretchPx + 2),
      });
      if (active) rafRef.current = requestAnimationFrame(tick);
      else rafRef.current = null;
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [reduced]);

  useEffect(() => {
    springsRef.current.stretch.t = targetStretch;
    if (prevWeightRef.current !== solution.displayWeight && prevWeightRef.current !== null) {
      springsRef.current.angle.v += (solution.displayWeight ?? 0) > prevWeightRef.current ? 55 : -42;
      springsRef.current.stretch.v += 40;
      playRigSound('chain_clink', weightKgRef.current ?? 15);
    }
    prevWeightRef.current = solution.displayWeight;
    startLoop();
  }, [targetStretch, solution.displayWeight, startLoop]);

  useEffect(() => {
    if (impulseKey !== prevImpulseRef.current) {
      prevImpulseRef.current = impulseKey;
      springsRef.current.angle.v += 78;
      playRigSound('chain_clink', weightKgRef.current ?? 15);
      startLoop();
    }
  }, [impulseKey, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 96">
      <Defs>
        <LinearGradient id={`${uid}-bt-iron`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.ironTop} />
          <Stop offset="100%" stopColor={rigPalette.ironDeep} />
        </LinearGradient>
      </Defs>
      <Path
        d="M118 14 Q180 28 242 14 L236 28 Q180 40 124 28 Z"
        fill={`url(#${uid}-bt-iron)`}
        stroke={rigPalette.ironEdge}
        strokeWidth={0.9}
      />
      <Circle cx={180} cy={32} r={4.2} fill="none" stroke={rigPalette.brassLight} strokeWidth={2.2} />
      <G transform={`translate(180 34) rotate(${frame.angle})`}>
        {[0, 1, 2].map((link) => (
          <Ellipse
            key={link}
            cx={0}
            cy={6 + link * (6 + frame.stretch * 0.28)}
            rx={2.6}
            ry={4.2}
            fill="none"
            stroke={rigPalette.steelMid}
            strokeWidth={1.6}
          />
        ))}
        {!solution.isEmpty ? (
          <G transform={`translate(0 ${28 + frame.stretch})`}>
            {solution.visualSleeveDisks.map((disk, idx) => {
              const r = 13 + disk.heightRatio * 10;
              return (
                <G key={disk.id} transform={`translate(${(idx - (solution.visualSleeveDisks.length - 1) / 2) * 4.5} 0)`}>
                  <Circle
                    cx={0}
                    cy={0}
                    r={r}
                    fill={`url(#${uid}-bt-iron)`}
                    stroke={getRigBandColor(disk.band, isDark)}
                    strokeWidth={2}
                  />
                  <Circle cx={0} cy={0} r={4.2} fill={rigPalette.bayBg} stroke={rigPalette.brassLight} strokeWidth={1.2} />
                </G>
              );
            })}
          </G>
        ) : null}
      </G>
    </Svg>
  );
}

/* ============================================================================
 * 6. COMPETITION KETTLEBELL — IPF Band + Curved-Base Center-of-Gravity Rock
 * ============================================================================ */
function KettlebellCoupledRigSvg({
  solution,
  rigPalette,
  isDark,
  uid,
  reduced,
  impulseKey,
}: SubRigProps): React.JSX.Element {
  const [frame, setFrame] = useState({ scale: solution.kettlebellScale, rock: 0 });
  const prevWeightRef = useRef(solution.displayWeight);
  const prevImpulseRef = useRef(impulseKey);
  const rafRef = useRef<number | null>(null);
  const springsRef = useRef({
    scale: { x: solution.kettlebellScale, v: 0, t: solution.kettlebellScale, k: 220, c: 20 } as Spring1D,
    rock: { x: 0, v: 0, t: 0, k: 92, c: 6.4 } as Spring1D,
  });

  const weightKgRef = useRef(solution.weightKg);
  weightKgRef.current = solution.weightKg;

  const startLoop = useCallback(() => {
    if (reduced) {
      springsRef.current.scale.x = springsRef.current.scale.t;
      springsRef.current.rock.x = 0;
      setFrame({ scale: springsRef.current.scale.t, rock: 0 });
      return;
    }
    if (rafRef.current !== null) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(0.032, Math.max(0.008, (now - last) / 1000));
      last = now;
      const s = springsRef.current;
      let active = false;
      active = stepSpring(s.scale, dt) || active;
      active = stepSpring(s.rock, dt) || active;
      setFrame({
        scale: clampRigValue(s.scale.x, RIG_VISUAL_CAPS.kbMinScale, RIG_VISUAL_CAPS.kbMaxScale),
        rock: clampRigValue(s.rock.x, -RIG_VISUAL_CAPS.kbMaxRockDeg, RIG_VISUAL_CAPS.kbMaxRockDeg),
      });
      if (active) rafRef.current = requestAnimationFrame(tick);
      else rafRef.current = null;
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [reduced]);

  useEffect(() => {
    springsRef.current.scale.t = solution.kettlebellScale;
    if (prevWeightRef.current !== solution.displayWeight && prevWeightRef.current !== null) {
      springsRef.current.rock.v += 48;
      playRigSound('kettlebell_thunk', weightKgRef.current ?? 16);
    }
    prevWeightRef.current = solution.displayWeight;
    startLoop();
  }, [solution.kettlebellScale, solution.displayWeight, startLoop]);

  useEffect(() => {
    if (impulseKey !== prevImpulseRef.current) {
      prevImpulseRef.current = impulseKey;
      springsRef.current.rock.v += 76;
      playRigSound('kettlebell_thunk', weightKgRef.current ?? 16);
      startLoop();
    }
  }, [impulseKey, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const bandColor = getRigBandColor(solution.kettlebellBand, isDark);

  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 96">
      <Defs>
        <LinearGradient id={`${uid}-kb-iron`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={rigPalette.ironTop} />
          <Stop offset="50%" stopColor={rigPalette.ironBody} />
          <Stop offset="100%" stopColor={rigPalette.ironDeep} />
        </LinearGradient>
      </Defs>
      <Line x1={68} y1={86} x2={292} y2={86} stroke={rigPalette.datumLine} strokeWidth={1} />
      <Ellipse cx={180} cy={85} rx={30 * frame.scale} ry={3.5} fill={rigPalette.shadowFill} opacity={0.6} />
      <G transform={`translate(180 84) rotate(${frame.rock}) scale(${frame.scale})`}>
        <Path d="M-18 -46 C-20 -72, 20 -72, 18 -46" fill="none" stroke={rigPalette.steelMid} strokeWidth={6} strokeLinecap="round" />
        <Path d="M-19 -54 L-16 -46 M19 -54 L16 -46" stroke={bandColor} strokeWidth={4.5} strokeLinecap="round" />
        <Path
          d="M-24 -38 C-30 -24, -28 -6, -18 0 L18 0 C28 -6, 30 -24, 24 -38 C16 -48, -16 -48, -24 -38 Z"
          fill={`url(#${uid}-kb-iron)`}
          stroke={rigPalette.ironEdge}
          strokeWidth={1}
        />
        <SvgText x={0} y={-18} textAnchor="middle" fill={rigPalette.plateText} fontSize="11.5" fontWeight="700">
          {solution.isEmpty ? '—' : fmtRigNum(solution.displayWeight ?? 0)}
        </SvgText>
      </G>
    </Svg>
  );
}

const KineticEquipmentRigInner = memo(function KineticEquipmentRigInner({
  exercise,
  weightKg,
  unit,
  impulseKey = 0,
  compact,
}: KineticEquipmentRigProps): React.JSX.Element {
  const { palette, mode, fonts, radii } = useTheme();
  const reduced = Boolean(useReducedMotion());
  const { height: winHeight } = useWindowDimensions();
  const isCompact = compact ?? winHeight < 700;
  const isDark = mode === 'dark';
  const rawUid = useId();
  const uid = useMemo(() => rawUid.replace(/[^a-zA-Z0-9_-]/g, ''), [rawUid]);

  const solution = useMemo(
    () => solveEquipmentRig(exercise, weightKg, unit),
    [exercise, weightKg, unit]
  );
  const rigPalette = useMemo(() => getEquipmentRigPalette(mode), [mode]);
  const rigType = solution.classification.rigType;

  const bayHeight = isCompact ? 110 : 126;
  const canvasHeight = isCompact ? 68 : 84;

  return (
    <View
      testID="kinetic-equipment-rig"
      accessible
      accessibilityLabel={`${solution.classification.rigLabel}: ${solution.breakdownText}`}
      style={[
        styles.bay,
        {
          height: bayHeight,
          borderRadius: radii.md,
          backgroundColor: rigPalette.bayBg,
          borderColor: rigPalette.bayBorder,
        },
      ]}
    >
      {/* Layer 1: Micro-Header */}
      <View style={styles.topRow}>
        <Text
          numberOfLines={1}
          style={[
            styles.identityText,
            { color: palette.inkSecondary, fontFamily: fonts.sansMedium },
          ]}
        >
          {solution.headerIdentity.replace(/\s*·\s*/g, '   ')}
        </Text>
        {solution.displayWeight !== null && solution.displayWeight > 0 ? (
          <Text
            style={[
              styles.weightBadge,
              { color: palette.inkPrimary, fontFamily: fonts.monoBold },
            ]}
          >
            {`${fmtRigNum(solution.displayWeight)}\u00A0${unit}`}
          </Text>
        ) : null}
      </View>

      {/* Layer 2: 2.5D Coupled Physics Canvas */}
      <View style={[styles.canvasWrap, { height: canvasHeight }]}>
        {rigType === 'barbell' ? (
          <BarbellCoupledRigSvg
            solution={solution}
            rigPalette={rigPalette}
            isDark={isDark}
            uid={uid}
            reduced={reduced}
            impulseKey={impulseKey}
          />
        ) : null}
        {rigType === 'cable_stack' ? (
          <CableStackCoupledRigSvg
            solution={solution}
            rigPalette={rigPalette}
            isDark={isDark}
            uid={uid}
            reduced={reduced}
            impulseKey={impulseKey}
          />
        ) : null}
        {rigType === 'dumbbell' ? (
          <DumbbellCoupledRigSvg
            solution={solution}
            rigPalette={rigPalette}
            isDark={isDark}
            uid={uid}
            reduced={reduced}
            impulseKey={impulseKey}
          />
        ) : null}
        {rigType === 'plate_sled' ? (
          <PlateSledCoupledRigSvg
            solution={solution}
            rigPalette={rigPalette}
            isDark={isDark}
            uid={uid}
            reduced={reduced}
            impulseKey={impulseKey}
          />
        ) : null}
        {rigType === 'weighted_belt' ? (
          <WeightedBeltCoupledRigSvg
            solution={solution}
            rigPalette={rigPalette}
            isDark={isDark}
            uid={uid}
            reduced={reduced}
            impulseKey={impulseKey}
          />
        ) : null}
        {rigType === 'kettlebell' ? (
          <KettlebellCoupledRigSvg
            solution={solution}
            rigPalette={rigPalette}
            isDark={isDark}
            uid={uid}
            reduced={reduced}
            impulseKey={impulseKey}
          />
        ) : null}
      </View>

      {/* Layer 3: Engraved Breakdown Strip */}
      <View style={[styles.bottomStrip, { borderTopColor: rigPalette.datumLine }]}>
        <Text
          numberOfLines={1}
          style={[
            styles.leftMath,
            { color: palette.inkTertiary, fontFamily: fonts.monoRegular },
          ]}
        >
          {solution.leftMathText.replace(/\s*·\s*/g, '   ')}
        </Text>
        {solution.breakdownChips.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chipsRow}
          >
            {solution.breakdownChips.map((chip, idx) => {
              const bg =
                chip.tone === 'brass'
                  ? rigPalette.chipBrassBg
                  : chip.tone === 'crimson'
                    ? rigPalette.chipCrimsonBg
                    : rigPalette.chipSteelBg;
              const border =
                chip.tone === 'brass'
                  ? rigPalette.chipBrassBorder
                  : chip.tone === 'crimson'
                    ? rigPalette.chipCrimsonBorder
                    : rigPalette.chipSteelBorder;
              const ink =
                chip.tone === 'brass'
                  ? rigPalette.chipBrassInk
                  : chip.tone === 'crimson'
                    ? rigPalette.chipCrimsonInk
                    : palette.inkPrimary;
              return (
                <View
                  key={`${chip.label}_${idx}`}
                  style={[styles.chip, { backgroundColor: bg, borderColor: border }]}
                >
                  <Text style={[styles.chipText, { color: ink, fontFamily: fonts.monoBold }]}>
                    {chip.label}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
        ) : null}
      </View>
    </View>
  );
});

export function KineticEquipmentRig(props: KineticEquipmentRigProps): React.JSX.Element {
  return (
    <WidgetErrorBoundary
      label="Equipment Rig"
      fallbackHint="Weight steppers remain fully active below."
      compact
    >
      <KineticEquipmentRigInner {...props} />
    </WidgetErrorBoundary>
  );
}

const styles = StyleSheet.create({
  bay: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  topRow: {
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  identityText: {
    fontSize: 10.5,
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  weightBadge: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  canvasWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bottomStrip: {
    height: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 3,
    borderTopWidth: 1,
  },
  leftMath: {
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  chipsScroll: {
    maxWidth: '62%',
    flexGrow: 0,
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
});
