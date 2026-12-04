import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { feedback, useReducedMotion } from '../lib/feedback.js';

/**
 * Restrained top-edge stacked notification pills (up to 3 items).
 * Zero motion-runtime overhead — uses GPU CSS transform + opacity only.
 */
export default function StackedToast({ toasts = [], onDismiss }) {
  const reduceMotion = useReducedMotion();
  const visible = Array.isArray(toasts) ? toasts.slice(-3).reverse() : [];

  if (visible.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="haki-toast absolute inset-x-0 z-50 px-screen flex flex-col items-center pointer-events-none"
      style={{
        bottom: 'calc(max(var(--safe-bottom), 10px) + 84px)',
      }}
    >
      <div className="relative w-full max-w-md">
        {visible.map((t, stackIdx) => {
          const offsetY = -stackIdx * 7;
          const scale = 1 - stackIdx * 0.035;
          const opacity = stackIdx === 0 ? 1 : stackIdx === 1 ? 0.72 : 0.45;
          return (
            <div
              key={t.id}
              style={{
                zIndex: 30 - stackIdx,
                opacity,
                transform: `translate3d(0, ${offsetY}px, 0) scale(${scale})`,
                transition: reduceMotion
                  ? 'none'
                  : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease-out',
                boxShadow: 'var(--shadow-sheet)',
              }}
              className={`${
                stackIdx === 0 ? 'relative haki-stagger-in' : 'absolute inset-x-0 top-0 pointer-events-none'
              } pointer-events-auto w-full px-4 min-h-12 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--hairline-strong)] flex items-center justify-between gap-2.5`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                <span className="text-meta font-semibold text-text-1 leading-snug break-words">
                  {t.message}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {t.undoFn && (
                  <button
                    type="button"
                    onClick={() => {
                      feedback.undo();
                      t.undoFn();
                      onDismiss?.(t.id, true);
                    }}
                    className="min-h-12 px-3 rounded-full bg-primary text-primary-ink text-caption font-bold flex items-center gap-1"
                  >
                    <RotateCcw size={12} />
                    <span>Undo</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => onDismiss?.(t.id, false)}
                  className="w-10 h-10 touch-48 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
