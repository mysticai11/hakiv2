import React, { useEffect, useRef, useState } from 'react';

/**
 * Dev/Perf-only rAF frame monitor.
 * Rendered ONLY when Vite runs with `--mode perf` (`import.meta.env.MODE === 'perf'`).
 * Tree-shaken completely out of standard production builds.
 */
export default function FrameMonitor({ screen = 'today' }) {
  const [stats, setStats] = useState({
    fps: 60,
    over20: 0,
    over50: 0,
    maxFrameMs: 0,
    lastTransition: screen,
  });
  const statsRef = useRef({
    screen,
    transitionStartMs: typeof performance !== 'undefined' ? performance.now() : 0,
    over20: 0,
    over50: 0,
    maxFrameMs: 0,
    framesInSecond: 0,
    fpsWindowStart: typeof performance !== 'undefined' ? performance.now() : 0,
    lastFps: 60,
  });

  useEffect(() => {
    const now = performance.now();
    statsRef.current.screen = screen;
    statsRef.current.transitionStartMs = now;
    statsRef.current.over20 = 0;
    statsRef.current.over50 = 0;
    statsRef.current.maxFrameMs = 0;
  }, [screen]);

  useEffect(() => {
    let rafId = 0;
    let prev = performance.now();

    const tick = (now) => {
      const dt = now - prev;
      prev = now;
      const st = statsRef.current;
      st.framesInSecond += 1;
      if (dt > st.maxFrameMs) st.maxFrameMs = Math.round(dt);

      const inTransitionWindow = now - st.transitionStartMs <= 1200;
      if (dt > 50) {
        st.over50 += 1;
        if (inTransitionWindow) {
          console.warn(`[HAKI perf] ${st.screen} frame >50ms: ${Math.round(dt)}ms`);
        }
      } else if (dt > 20) {
        st.over20 += 1;
        if (inTransitionWindow) {
          console.info(`[HAKI perf] ${st.screen} frame >20ms: ${Math.round(dt)}ms`);
        }
      }

      if (now - st.fpsWindowStart >= 500) {
        const elapsedSec = Math.max(0.1, (now - st.fpsWindowStart) / 1000);
        st.lastFps = Math.min(120, Math.round(st.framesInSecond / elapsedSec));
        st.framesInSecond = 0;
        st.fpsWindowStart = now;
        setStats({
          fps: st.lastFps,
          over20: st.over20,
          over50: st.over50,
          maxFrameMs: st.maxFrameMs,
          lastTransition: st.screen,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-2 right-2 z-50 rounded-lg px-2 py-1 text-caption font-clock font-semibold bg-black/85 text-white border border-white/20 leading-tight"
    >
      <div>
        {stats.lastTransition} · {stats.fps}fps · max {stats.maxFrameMs}ms
      </div>
      <div>
        &gt;20ms: {stats.over20} · &gt;50ms: {stats.over50}
        {typeof window !== 'undefined' && window.__HAKI_PERF__
          ? ` · app:${window.__HAKI_PERF__.appRenders || 0} wk:${window.__HAKI_PERF__.workoutRenders || 0}`
          : ''}
      </div>
    </div>
  );
}
