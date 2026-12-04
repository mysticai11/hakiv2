/**
 * Native Mobile Gesture Utilities for HAKI
 * Provides conflict-free horizontal tab swipes, Android/iOS left-edge back swipes,
 * and vertical pull-to-minimize header gestures.
 */

import { useRef } from 'react';
import { backStack } from './backStack.js';

export function shouldIgnoreSwipeTarget(target, rootEl) {
  if (!target || typeof target.closest !== 'function') return false;
  if (
    target.closest(
      'input, textarea, select, [contenteditable="true"], svg, [role="dialog"], [aria-modal="true"], [data-no-tab-swipe="true"], [data-swipe-row="true"]'
    )
  ) {
    return true;
  }
  // Respect horizontally scrollable strips (exercise jump strip, measurement chips, etc.)
  let el = target;
  while (el && el !== rootEl) {
    if (el.scrollWidth > el.clientWidth + 6 && typeof getComputedStyle === 'function') {
      const ov = getComputedStyle(el).overflowX;
      if (ov === 'auto' || ov === 'scroll') return true;
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Returns pointer/touch handlers for natural horizontal swiping & edge-back gestures.
 * Only activates for touch/pen (or left-edge predictive back) with strict 1.55x axis lock
 * so vertical scroll remains 100% native and jitter-free.
 */
export function useSwipeNavigation({
  enabled = true,
  onSwipeLeft = null,
  onSwipeRight = null,
  onEdgeSwipeRight = null,
  minDistance = 54,
  edgeZonePx = 36,
  systemEdgeMarginPx = 24,
} = {}) {
  const ref = useRef({
    active: false,
    x0: 0,
    y0: 0,
    t0: 0,
    isEdgeLeft: false,
    pointerId: null,
  });

  if (!enabled) return {};

  const reset = () => {
    ref.current.active = false;
    ref.current.pointerId = null;
  };

  return {
    onPointerDown: (e) => {
      if (backStack.size > 0) return;
      if (e.button && e.button !== 0) return;
      if (e.isPrimary === false) {
        reset();
        return;
      }
      const isTouchLike = e.pointerType === 'touch' || e.pointerType === 'pen';
      const rect = e.currentTarget?.getBoundingClientRect?.();
      const relX = rect ? e.clientX - rect.left : e.clientX;
      const viewportW = rect?.width || (typeof window !== 'undefined' ? window.innerWidth : 390);
      // Reserve outer 24px screen bezels for Android/iOS OS system back gesture
      if (relX < systemEdgeMarginPx || relX > viewportW - systemEdgeMarginPx) return;
      const inLeftEdge = relX <= systemEdgeMarginPx + edgeZonePx;
      // Only handle touch/pen for body swipes, or edge-drag on desktop emulation
      if (!isTouchLike && !inLeftEdge) return;
      if (shouldIgnoreSwipeTarget(e.target, e.currentTarget)) return;

      ref.current = {
        active: true,
        x0: e.clientX,
        y0: e.clientY,
        t0: Date.now(),
        isEdgeLeft: inLeftEdge,
        pointerId: e.pointerId,
      };
    },
    onPointerCancel: reset,
    onPointerUp: (e) => {
      const st = ref.current;
      if (!st.active || (st.pointerId != null && e.pointerId !== st.pointerId)) {
        reset();
        return;
      }
      const dx = e.clientX - st.x0;
      const dy = e.clientY - st.y0;
      const dt = Math.max(1, Date.now() - st.t0);
      reset();

      if (dt > 900) return;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      const quickFlick = dt < 260 && absX >= 38 && absX > absY * 1.45;
      if (!quickFlick && (absX < minDistance || absX < absY * 1.55)) return;

      if (dx > 0) {
        if (st.isEdgeLeft && onEdgeSwipeRight) {
          onEdgeSwipeRight();
        } else if (onSwipeRight) {
          onSwipeRight();
        }
      } else if (dx < 0 && onSwipeLeft) {
        onSwipeLeft();
      }
    },
  };
}
