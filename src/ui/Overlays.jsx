import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, RotateCcw } from 'lucide-react';
import { backStack } from '../data/backStack.js';
import { feedback, useReducedMotion } from '../lib/feedback.js';
import { useSkin } from './useSkin.js';
import { Button } from './Controls.jsx';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function trapFocusKeyDown(e, container) {
  if (e.key !== 'Tab' || !container) return;
  const focusables = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
  if (focusables.length === 0) {
    e.preventDefault();
    container.focus?.();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === container)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * Unified Native Bottom Sheet primitive built on pure GPU CSS transitions + 1:1 Pointer Drag,
 * configurable snap points, velocity dismissal, LIFO backStack, and focus trapping.
 */
export function Sheet({
  isOpen,
  onClose,
  title,
  children,
  footer = null,
  bodyScrollable = true,
  snapPoints = null, // e.g. [0.58, 0.92]
  initialSnap = 0,
}) {
  const sheetId = useId();
  const reduceMotion = useReducedMotion();
  const [snapIdx, setSnapIdx] = useState(initialSnap);
  const [mounted, setMounted] = useState(Boolean(isOpen));
  const [visible, setVisible] = useState(false);

  if (isOpen && !mounted) {
    setMounted(true);
  }
  if (!isOpen && visible) {
    setVisible(false);
  }

  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const dragRef = useRef({
    active: false,
    pointerId: null,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
    offsetY: 0,
  });

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const hasSnaps = Array.isArray(snapPoints) && snapPoints.length >= 2;
  const activeSnap = hasSnaps ? snapPoints[Math.min(snapIdx, snapPoints.length - 1)] : 0.90;

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let exitTimer = 0;

    if (isOpen) {
      if (!previousFocusRef.current) {
        previousFocusRef.current = document.activeElement;
      }
      if (panelRef.current) {
        panelRef.current.style.transition = '';
        panelRef.current.style.transform = '';
      }
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setVisible(true);
          const panel = panelRef.current;
          if (panel && !panel.contains(document.activeElement)) {
            panel.focus?.({ preventScroll: true });
          }
        });
      });
    } else if (mounted) {
      dragRef.current.active = false;
      dragRef.current.offsetY = 0;
      const exitDelay = reduceMotion ? 20 : 195;
      exitTimer = setTimeout(() => {
        setMounted(false);
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        if (prev && prev.isConnected && typeof prev.focus === 'function') {
          prev.focus({ preventScroll: true });
        }
      }, exitDelay);
    }

    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (exitTimer) clearTimeout(exitTimer);
    };
  }, [isOpen, mounted, reduceMotion]);

  useEffect(() => {
    if (!isOpen) return undefined;
    backStack.push(sheetId, () => onCloseRef.current?.());
    const onKey = (e) => {
      if (!backStack.isTop(sheetId)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current?.();
      } else if (e.key === 'Tab') {
        trapFocusKeyDown(e, panelRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      backStack.remove(sheetId);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, sheetId]);

  if (typeof document === 'undefined' || !mounted) return null;

  const portalTarget = document.getElementById('app-shell') || document.body;

  const handleClose = () => {
    setSnapIdx(initialSnap);
    onCloseRef.current?.();
  };

  const handlePointerDown = (e) => {
    if (reduceMotion || e.target.closest('button')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const now = performance.now();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: now,
      velocityY: 0,
      offsetY: 0,
    };
    if (panelRef.current) {
      panelRef.current.style.transition = 'none';
    }
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d.active || e.pointerId !== d.pointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastTime);
    d.velocityY = ((e.clientY - d.lastY) / dt) * 1000;
    d.lastY = e.clientY;
    d.lastTime = now;

    const rawDy = e.clientY - d.startY;
    let clampedDy;
    if (rawDy < 0) {
      const canExpand = hasSnaps && snapIdx < snapPoints.length - 1;
      clampedDy = canExpand ? Math.max(-60, rawDy * 0.45) : Math.max(-24, rawDy * 0.1);
    } else {
      clampedDy = rawDy;
    }
    d.offsetY = rawDy;
    if (panelRef.current) {
      panelRef.current.style.transform = `translate3d(0, ${clampedDy.toFixed(1)}px, 0)`;
    }
  };

  const handlePointerEnd = (e) => {
    const d = dragRef.current;
    if (!d.active || e.pointerId !== d.pointerId) return;
    d.active = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    const panel = panelRef.current;
    if (panel) {
      panel.style.transition = reduceMotion
        ? 'none'
        : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease-out';
    }

    const offset = d.offsetY;
    const vel = d.velocityY;
    d.offsetY = 0;

    if (hasSnaps && offset < -48 && snapIdx < snapPoints.length - 1) {
      feedback.select();
      setSnapIdx(snapPoints.length - 1);
      if (panel) panel.style.transform = 'translate3d(0, 0, 0)';
      return;
    }
    if (hasSnaps && offset > 48 && snapIdx > 0 && vel < 520) {
      feedback.select();
      setSnapIdx(0);
      if (panel) panel.style.transform = 'translate3d(0, 0, 0)';
      return;
    }
    if (offset > 96 || (offset > 32 && vel > 450)) {
      feedback.tap();
      if (panel) panel.style.transform = '';
      handleClose();
    } else if (panel) {
      panel.style.transform = 'translate3d(0, 0, 0)';
    }
  };

  const backdropStyle = {
    backgroundColor: 'var(--backdrop)',
    opacity: visible ? 1 : 0,
    transition: reduceMotion ? 'none' : 'opacity 140ms ease-out',
  };

  const panelMotionStyle = visible
    ? { transform: 'translate3d(0, 0, 0)', opacity: 1 }
    : { transform: reduceMotion ? 'translate3d(0, 0, 0)' : 'translate3d(0, 32px, 0)', opacity: 0 };

  return createPortal(
    <div
      className="absolute inset-0 z-50 flex items-end justify-center"
      style={backdropStyle}
      onClick={handleClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Sheet'}
        onClick={(e) => e.stopPropagation()}
        style={{
          ...panelMotionStyle,
          willChange: 'transform, opacity',
          transition: reduceMotion
            ? 'none'
            : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease-out',
          maxHeight: `calc(${Math.round(activeSnap * 100)}dvh - var(--safe-top) - var(--gutter) * 2)`,
          backgroundColor: 'var(--surface-1)',
          borderTop: '1px solid var(--hairline-strong)',
          borderLeft: '1px solid var(--hairline)',
          borderRight: '1px solid var(--hairline)',
          borderBottom: 'none',
          borderTopLeftRadius: 'var(--panel-r)',
          borderTopRightRadius: 'var(--panel-r)',
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
          boxShadow: 'var(--shadow-sheet)',
        }}
        className="w-full max-w-lg flex flex-col overflow-hidden outline-none focus:outline-none focus-visible:outline-none"
      >
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div
            aria-hidden="true"
            className="w-9 h-1 rounded-full bg-[var(--hairline-strong)] mx-auto mt-2.5"
          />
          <div className="px-5 pt-2 pb-2.5 border-b border-[var(--hairline)] flex items-center justify-between gap-3">
            <h2
              className="font-heading font-medium text-[var(--text-primary)] leading-snug break-words min-w-0 flex-1"
              style={{ fontSize: 'var(--type-h2)' }}
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="touch-48 w-9 h-9 rounded-full bg-surface-2 border border-line flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] ui-press shrink-0"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div
          className={
            bodyScrollable
              ? 'scroll-area flex-1 min-h-0 px-5 pt-4 pb-6 space-y-4'
              : 'flex-1 min-h-0 px-5 pt-3 pb-4 flex flex-col overflow-hidden'
          }
          style={!footer ? { paddingBottom: '24px' } : undefined}
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 px-5 pt-3 pb-5 bg-[var(--surface-1)] border-t border-[var(--hairline)]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    portalTarget
  );
}

/**
 * Focused Decision Dialog built on LIFO backStack, CSS GPU transitions, & focus trapping.
 */
export function Dialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
}) {
  const dialogId = useId();
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(Boolean(isOpen));
  const [visible, setVisible] = useState(false);

  if (isOpen && !mounted) {
    setMounted(true);
  }
  if (!isOpen && visible) {
    setVisible(false);
  }

  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let exitTimer = 0;

    if (isOpen) {
      if (!previousFocusRef.current) {
        previousFocusRef.current = document.activeElement;
      }
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setVisible(true);
          const panel = panelRef.current;
          if (panel && !panel.contains(document.activeElement)) {
            panel.focus?.({ preventScroll: true });
          }
        });
      });
    } else if (mounted) {
      exitTimer = setTimeout(() => {
        setMounted(false);
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        if (prev && prev.isConnected && typeof prev.focus === 'function') {
          prev.focus({ preventScroll: true });
        }
      }, reduceMotion ? 20 : 175);
    }

    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (exitTimer) clearTimeout(exitTimer);
    };
  }, [isOpen, mounted, reduceMotion]);

  useEffect(() => {
    if (!isOpen) return undefined;
    backStack.push(dialogId, () => onCloseRef.current?.());
    const onKey = (e) => {
      if (!backStack.isTop(dialogId)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current?.();
      } else if (e.key === 'Tab') {
        trapFocusKeyDown(e, panelRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      backStack.remove(dialogId);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, dialogId]);

  if (typeof document === 'undefined' || !mounted) return null;

  const dialogPortalTarget = document.getElementById('app-shell') || document.body;

  return createPortal(
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-5"
      style={{
        backgroundColor: 'var(--backdrop)',
        opacity: visible ? 1 : 0,
        transition: reduceMotion ? 'none' : 'opacity 140ms ease-out',
      }}
      onClick={() => onCloseRef.current?.()}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--surface-1)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--hairline-strong)',
          boxShadow: 'var(--surface-highlight)',
          opacity: visible ? 1 : 0,
          transform: visible
            ? 'translate3d(0, 0, 0) scale(1)'
            : reduceMotion
              ? 'none'
              : 'translate3d(0, 8px, 0) scale(0.95)',
          willChange: 'transform, opacity',
          transition: reduceMotion
            ? 'none'
            : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease-out',
        }}
        className="w-full max-w-sm p-5 space-y-4 outline-none focus:outline-none focus-visible:outline-none"
      >
        <div className="space-y-1.5">
          <h2
            className="font-heading font-bold text-[var(--text-primary)]"
            style={{ fontSize: 'var(--type-h3)' }}
          >
            {title}
          </h2>
          {message && (
            <p
              className="text-[var(--text-secondary)] leading-relaxed"
              style={{ fontSize: 'var(--type-meta)' }}
            >
              {message}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2.5 pt-1">
          <Button variant="secondary" fullWidth onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            fullWidth
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    dialogPortalTarget
  );
}

/**
 * Stacked pill Toast queue (up to 3 items, Undo CTA, GPU CSS transform/opacity only).
 */
export function Toast({ toasts = [], onDismiss }) {
  const { skin } = useSkin();
  const reduceMotion = useReducedMotion();
  const visible = Array.isArray(toasts) ? toasts.slice(-3).reverse() : [];

  if (visible.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 z-50 px-screen flex flex-col items-center pointer-events-none"
      style={{ bottom: 'calc(max(var(--safe-bottom), 10px) + 84px)' }}
    >
      <div className="relative w-full max-w-md">
        {visible.map((t, idx) => {
          const offsetY = -idx * 7;
          const scale = 1 - idx * 0.035;
          const opacity = idx === 0 ? 1 : idx === 1 ? 0.72 : 0.45;
          return (
            <div
              key={t.id}
              style={{
                zIndex: 30 - idx,
                opacity,
                transform: `translate3d(0, ${offsetY}px, 0) scale(${scale})`,
                transition: reduceMotion
                  ? 'none'
                  : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease-out',
                backgroundColor: 'var(--surface-2)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--hairline-strong)',
                boxShadow: 'var(--surface-highlight)',
              }}
              className={`${
                idx === 0 ? 'relative haki-fade-in' : 'absolute inset-x-0 top-0 pointer-events-none'
              } pointer-events-auto w-full px-4 min-h-12 py-2 flex items-center justify-between gap-2.5`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--primary)' }}
                />
                <span
                  className="font-semibold text-[var(--text-primary)] break-words"
                  style={{ fontSize: 'var(--type-meta)' }}
                >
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
                    style={{
                      backgroundColor: 'var(--primary)',
                      color: 'var(--primary-ink)',
                      borderRadius: 'var(--radius-full)',
                      fontSize: 'var(--type-caption)',
                    }}
                    className="min-h-12 px-3 font-bold inline-flex items-center gap-1"
                  >
                    <RotateCcw size={12} strokeWidth={skin.iconStroke} />
                    <span>Undo</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => onDismiss?.(t.id, false)}
                  className="w-12 h-12 -mr-2 rounded-full flex items-center justify-center text-[var(--text-tertiary)]"
                >
                  <X size={14} strokeWidth={skin.iconStroke} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
