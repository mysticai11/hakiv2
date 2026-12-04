import React, { useRef, useState } from 'react';
import { feedback, isReducedMotionPreferred } from '../lib/feedback.js';

/**
 * Tactile quantized detent slider driven strictly by GPU transforms (`scaleX` + `translate3d`).
 * Zero layout-property transitions (`left`/`width`), rubber-band boundary stretch, >= 48px target.
 */
export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  formatValue = (v) => String(v),
  ariaLabel = 'Adjust value',
  tickCount = 9,
  className = '',
}) {
  const trackRef = useRef(null);
  const lastStepRef = useRef(value);
  const [dragging, setDragging] = useState(false);
  const [stretchPx, setStretchPx] = useState(0);
  const [trackWidthPx, setTrackWidthPx] = useState(260);

  const safeMin = Number(min) || 0;
  const safeMax = Number(max) > safeMin ? Number(max) : safeMin + 1;
  const safeStep = Number(step) > 0 ? Number(step) : 1;
  const parsedVal = value == null || value === '' ? NaN : Number(value);
  const clamped = Math.max(safeMin, Math.min(safeMax, Number.isFinite(parsedVal) ? parsedVal : safeMin));
  const ratio = (clamped - safeMin) / (safeMax - safeMin);
  const reduceMotion = isReducedMotionPreferred();

  const quantize = (raw) => {
    const steps = Math.round((raw - safeMin) / safeStep);
    const snapped = Math.round((safeMin + steps * safeStep) * 100) / 100;
    return Math.max(safeMin, Math.min(safeMax, snapped));
  };

  const syncTrackWidth = () => {
    const w = trackRef.current?.clientWidth;
    if (w && w !== trackWidthPx) setTrackWidthPx(w);
  };

  const updateFromClientX = (clientX, allowOverscroll = true) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.width !== trackWidthPx) setTrackWidthPx(rect.width);
    const rawRatio = (clientX - rect.left) / Math.max(1, rect.width);

    if (allowOverscroll && !reduceMotion) {
      if (rawRatio < 0) setStretchPx(-Math.min(10, Math.sqrt(Math.abs(rawRatio) * rect.width) * 1.4));
      else if (rawRatio > 1) setStretchPx(Math.min(10, Math.sqrt((rawRatio - 1) * rect.width) * 1.4));
      else if (stretchPx !== 0) setStretchPx(0);
    }

    const bounded = Math.max(0, Math.min(1, rawRatio));
    const nextVal = quantize(safeMin + bounded * (safeMax - safeMin));
    if (nextVal !== lastStepRef.current) {
      lastStepRef.current = nextVal;
      feedback.detent();
      onChange?.(nextVal);
    }
  };

  const handleKeyDown = (e) => {
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = quantize(clamped + safeStep);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = quantize(clamped - safeStep);
    else if (e.key === 'Home') next = safeMin;
    else if (e.key === 'End') next = safeMax;
    if (next !== null && next !== clamped) {
      e.preventDefault();
      lastStepRef.current = next;
      feedback.detent();
      onChange?.(next);
    }
  };

  const thumbOffsetX = Math.max(12, Math.min(trackWidthPx - 12, ratio * trackWidthPx)) - 12;

  return (
    <div data-no-tab-swipe="true" className={`select-none ${className}`}>
      <div
        ref={(node) => {
          trackRef.current = node;
          if (node && node.clientWidth && Math.abs(node.clientWidth - trackWidthPx) > 4) {
            setTrackWidthPx(node.clientWidth);
          }
        }}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={safeMin}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        aria-valuetext={formatValue(clamped)}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => {
          if (e.button && e.button !== 0) return;
          e.stopPropagation();
          syncTrackWidth();
          try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
          lastStepRef.current = clamped;
          setDragging(true);
          updateFromClientX(e.clientX, true);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromClientX(e.clientX, true);
        }}
        onPointerUp={() => {
          setDragging(false);
          setStretchPx(0);
        }}
        onPointerCancel={() => {
          setDragging(false);
          setStretchPx(0);
        }}
        className="relative h-12 flex items-center touch-none cursor-pointer focus-visible:outline-none"
      >
        <div
          className="relative w-full h-3 rounded-full ui-well overflow-visible"
          style={{
            transform: `translate3d(${stretchPx}px, 0, 0)`,
            transition: dragging || reduceMotion ? 'none' : 'transform var(--dur-base) var(--ease-out)',
          }}
        >
          <div className="absolute inset-0 rounded-full overflow-hidden">
            <div
              className="h-full w-full origin-left will-change-transform"
              style={{
                backgroundColor: 'var(--primary)',
                transform: `scaleX(${Math.max(0, Math.min(1, ratio))})`,
              }}
            />
          </div>

          <div className="absolute inset-x-2 inset-y-0 flex items-center justify-between pointer-events-none" aria-hidden="true">
            {Array.from({ length: tickCount }).map((_, idx) => (
              <span
                key={idx}
                className="w-0.5 h-1.5 rounded-full bg-[var(--text-tertiary)] opacity-45"
              />
            ))}
          </div>

          <div
            className="absolute top-1/2 left-0 w-6 h-6 rounded-full pointer-events-none will-change-transform"
            style={{
              backgroundColor: 'var(--primary)',
              border: '2px solid var(--bg)',
              transform: `translate3d(${thumbOffsetX}px, -50%, 0) scale(${dragging && !reduceMotion ? 1.12 : 1})`,
              transition: reduceMotion ? 'none' : 'transform var(--dur-fast) var(--ease-expressive)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
