import React from 'react';
import HakiLogo from './HakiLogo.jsx';

/**
 * Finite one-shot launch splash choreography inside #app-shell.
 * Seamless handoff from HTML .haki-preboot into revealed screen.
 */
export default function LaunchSplash({
  phase = 'playing',
  animate = false,
  reduceMotion = false,
}) {
  if (phase === 'done') return null;

  const isExiting = phase === 'exiting';
  const playMotion = animate && !reduceMotion;

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 z-50 bg-bg flex flex-col items-center justify-center select-none ${
        isExiting ? 'pointer-events-none haki-splash-exit' : ''
      }`}
    >
      <div
        className={`flex flex-col items-center -translate-y-4 ${
          isExiting ? 'haki-splash-exit-mark' : ''
        }`}
      >
        <HakiLogo size={80} animated={playMotion} />
        <span
          className={`mt-5 font-heading text-h2 font-semibold text-text-1 leading-none haki-splash-wordmark ${
            playMotion ? 'haki-splash-wordmark-anim' : ''
          }`}
        >
          HAKI
        </span>
        <span
          aria-hidden="true"
          className={`mt-3 block h-0.5 w-8 rounded-full bg-ember haki-splash-rule ${
            playMotion ? 'haki-splash-rule-anim' : ''
          }`}
        />
      </div>
    </div>
  );
}
