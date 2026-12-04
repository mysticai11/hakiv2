import React from 'react';
import { isReducedMotionPreferred } from '../lib/feedback.js';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Lightweight GPU-composited mechanical odometer readout for summary & telemetry totals.
 * Animates individual digits with translate3d only; never used on high-frequency keypad input.
 */
export default function RollingNumber({
  value,
  format = (v) => String(v ?? ''),
  className = '',
  durationMs = 320,
}) {
  const formatted = String(format(value));
  const reduceMotion = isReducedMotionPreferred();
  const safeDurationMs = Math.min(600, Math.max(120, Number(durationMs) || 320));

  if (reduceMotion) {
    return <span className={`font-tabular ${className}`}>{formatted}</span>;
  }

  const chars = formatted.split('');
  return (
    <span className={`inline-flex items-baseline font-tabular ${className}`} aria-label={formatted}>
      <span className="inline-flex items-baseline" aria-hidden="true">
        {chars.map((ch, idx) => {
          const digit = ch >= '0' && ch <= '9' ? Number(ch) : -1;
          if (digit < 0) {
            return (
              <span key={`s-${idx}`} className="inline-block">
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            );
          }
          return (
            <span
              key={`d-${chars.length - idx}`}
              className="relative inline-block overflow-hidden h-[1.16em] leading-[1.16] align-baseline"
            >
              <span
                className="flex flex-col will-change-transform"
                style={{
                  transform: `translate3d(0, -${digit * 10}%, 0)`,
                  transition: `transform ${safeDurationMs}ms var(--spring-fast)`,
                }}
              >
                {DIGITS.map((d) => (
                  <span key={d} className="h-[1.16em] leading-[1.16] block">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
