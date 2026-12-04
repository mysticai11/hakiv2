import React, { useState, useRef } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { feedback } from '../lib/feedback.js';

/**
 * Bidirectional Swipe Row for Active Workout Sets:
 * - Drives transform directly via DOM ref during pointermove (zero React re-renders or Framer Motion overhead)
 * - Swipe right (>= 72px) on pending set -> Complete / Log set
 * - Swipe left (<= -72px) -> Delete set (hidden cleanly at rest)
 */
export default function SwipeableSetRow({
  isCompleted,
  canDelete = true,
  onSwipeComplete,
  onSwipeDelete,
  onDeleteBlocked,
  className = '',
  children,
}) {
  const contentRef = useRef(null);
  const offsetRef = useRef(0);
  const [swipeDir, setSwipeDir] = useState(null); // 'right' | 'left' | null
  const [armed, setArmed] = useState(false);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lockedAxis: null,
    firedHaptic: false,
    dir: null,
    lastArmed: false,
  });
  const suppressClickRef = useRef(false);

  const applyTransform = (px, animateBack = false) => {
    offsetRef.current = px;
    const el = contentRef.current;
    if (!el) return;
    el.style.transition = animateBack
      ? 'transform 160ms cubic-bezier(0.23, 1, 0.32, 1)'
      : 'none';
    el.style.transform = `translate3d(${px}px, 0, 0)`;
  };

  const handlePointerDown = (e) => {
    suppressClickRef.current = false;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    if (e.clientX < 24 || e.clientX > vw - 24) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      lockedAxis: null,
      firedHaptic: false,
      dir: null,
      lastArmed: false,
    };
  };

  const handlePointerMove = (e) => {
    const st = dragRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (!st.lockedAxis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      const allowRight = dx > 0 && !isCompleted && Boolean(onSwipeComplete);
      const allowLeft = dx < 0 && Boolean(onSwipeDelete);
      if (Math.abs(dx) > Math.abs(dy) * 1.5 && (allowRight || allowLeft)) {
        st.lockedAxis = 'x';
        suppressClickRef.current = true;
        try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { }
      } else {
        st.active = false;
        return;
      }
    }

    if (st.lockedAxis === 'x') {
      let clamped = 0;
      let nextDir = null;
      let nextArmed = false;

      if (dx > 0 && !isCompleted && onSwipeComplete) {
        clamped = Math.min(104, dx);
        nextDir = 'right';
        nextArmed = clamped >= 72;
        if (nextArmed && !st.firedHaptic) {
          st.firedHaptic = true;
          feedback.select();
        } else if (!nextArmed) {
          st.firedHaptic = false;
        }
      } else if (dx < 0 && onSwipeDelete) {
        const minPull = canDelete ? -104 : -34;
        clamped = Math.max(minPull, canDelete ? dx : dx * 0.35);
        nextDir = 'left';
        nextArmed = canDelete && clamped <= -72;
        if (nextArmed && !st.firedHaptic) {
          st.firedHaptic = true;
          feedback.warning();
        } else if (!nextArmed) {
          st.firedHaptic = false;
        }
      }

      if (nextDir !== st.dir) {
        st.dir = nextDir;
        setSwipeDir(nextDir);
      }
      if (nextArmed !== st.lastArmed) {
        st.lastArmed = nextArmed;
        setArmed(nextArmed);
      }
      applyTransform(clamped, false);
    }
  };

  const resetVisual = () => {
    setSwipeDir(null);
    setArmed(false);
    applyTransform(0, true);
  };

  const handlePointerUp = () => {
    const st = dragRef.current;
    if (!st.active && st.lockedAxis !== 'x') return;
    st.active = false;
    const finalOffset = offsetRef.current;
    resetVisual();

    if (finalOffset >= 72 && !isCompleted) {
      onSwipeComplete?.();
    } else if (finalOffset <= -72 && canDelete) {
      onSwipeDelete?.();
    } else if (finalOffset <= -26 && !canDelete) {
      onDeleteBlocked?.();
    }

    if (suppressClickRef.current) {
      setTimeout(() => { suppressClickRef.current = false; }, 40);
    }
  };

  return (
    <div data-swipe-row="true" data-no-tab-swipe="true" className="relative overflow-hidden">
      {swipeDir === 'right' && (
        <div
          className={`absolute inset-0 flex items-center pl-4 text-caption font-bold transition-colors ${armed ? 'bg-primary text-primary-ink' : 'bg-surface-2 text-text-1'}`}
        >
          <Check size={15} strokeWidth={2.4} className="mr-1.5" />
          <span>{armed ? 'Release to log' : 'Swipe to log'}</span>
        </div>
      )}

      {swipeDir === 'left' && (
        <div
          className={`absolute inset-0 flex items-center justify-end pr-4 text-caption font-bold transition-colors ${armed ? 'bg-red text-white' : 'bg-danger-soft text-red'}`}
        >
          <span>{!canDelete ? 'Keep 1 set' : armed ? 'Release to delete' : 'Delete set'}</span>
          <Trash2 size={15} strokeWidth={2.2} className="ml-1.5" />
        </div>
      )}

      <div
        ref={contentRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
        className={`${className} touch-pan-y relative z-10 will-change-transform`}
      >
        {children}
      </div>
    </div>
  );
}
