/**
 * Unified Native Hardware Feedback Module for HAKI
 * Studio-grade offline physical acoustic synthesis (bandpass micro-transients +
 * warm lowpass-filtered harmonic envelopes) paired with calibrated Capacitor Haptics.
 * Independently honors Settings toggles (hapticsEnabled & soundEnabled) plus OS
 * prefers-reduced-motion, and no-ops safely in Node/SSR.
 */

import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { nativeBridge } from '../data/native.js';

let _audioCtx = null;
let _noiseBuffer = null;

export function isReducedMotionPreferred() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => isReducedMotionPreferred());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

export function canTriggerHaptics({ ignoreReducedMotion = false } = {}) {
  if (!Capacitor.isNativePlatform()) return false;
  if (nativeBridge.hapticsEnabled === false) return false;
  if (!ignoreReducedMotion && isReducedMotionPreferred()) return false;
  return true;
}

export function canTriggerSound({ ignoreReducedMotion = false } = {}) {
  if (typeof window === 'undefined') return false;
  if (nativeBridge.soundEnabled === false) return false;
  if (!ignoreReducedMotion && isReducedMotionPreferred()) return false;
  return typeof (window.AudioContext || window.webkitAudioContext) === 'function';
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!_audioCtx) {
    _audioCtx = new Ctx();
  }
  if (_audioCtx.state === 'suspended') {
    _audioCtx.resume().catch(() => {});
  }
  return _audioCtx;
}

function getNoiseBuffer(ctx) {
  if (!ctx) return null;
  if (_noiseBuffer && _noiseBuffer.sampleRate === ctx.sampleRate) {
    return _noiseBuffer;
  }
  const len = Math.max(128, Math.round(ctx.sampleRate * 0.014));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
  }
  _noiseBuffer = buf;
  return buf;
}

/**
 * Synthesizes a crisp mechanical contact click from cached filtered white noise.
 */
function playTransientClick({ freq = 2200, q = 3.2, duration = 0.006, gain = 0.032, delay = 0 } = {}) {
  if (!canTriggerSound()) return;
  try {
    const ctx = getAudioContext();
    const buf = getNoiseBuffer(ctx);
    if (!ctx || !buf) return;
    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.setValueAtTime(q, start);

    const amp = ctx.createGain();
    const safeGain = Math.min(0.08, Math.max(0.004, gain));
    amp.gain.setValueAtTime(safeGain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.003, duration));

    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start(start);
    src.stop(start + Math.max(0.008, duration + 0.004));
  } catch {
    // Web Audio failure or autoplay gate must never interrupt UI interaction.
  }
}

/**
 * Plays warm lowpass-filtered oscillator envelopes for musical confirmation cues.
 */
function playHarmonic(steps = [], { cutoffHz = 2600 } = {}) {
  if (!canTriggerSound() || !Array.isArray(steps) || steps.length === 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const base = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoffHz, base);
    lp.connect(ctx.destination);

    for (const s of steps) {
      const start = base + (s.delay || 0);
      const dur = Math.max(0.008, s.duration || 0.025);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = s.type || 'sine';
      osc.frequency.setValueAtTime(s.freq, start);
      if (s.freqEnd && s.freqEnd > 0) {
        osc.frequency.exponentialRampToValueAtTime(s.freqEnd, start + dur);
      }
      const peak = Math.min(0.085, Math.max(0.004, s.gain ?? 0.032));
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(lp);
      osc.start(start);
      osc.stop(start + dur + 0.006);
    }
  } catch {
    // Web Audio failure or autoplay gate must never interrupt UI interaction.
  }
}

async function runSafe(fn) {
  try {
    await fn();
  } catch {
    // Native plugin failures must never break user interaction.
  }
}

export const feedback = {
  /** Crisp physical micro-tick for navigation and surface taps */
  async tap() {
    playTransientClick({ freq: 1900, q: 2.8, duration: 0.005, gain: 0.028 });
    playHarmonic([{ freq: 400, freqEnd: 290, duration: 0.014, gain: 0.016, type: 'sine' }], { cutoffHz: 1800 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.selectionChanged());
  },

  /** Clean ceramic detent for pickers, segmented controls, and cell focus */
  async select() {
    playTransientClick({ freq: 2400, q: 3.4, duration: 0.006, gain: 0.03 });
    playHarmonic([{ freq: 680, freqEnd: 540, duration: 0.016, gain: 0.02, type: 'triangle' }], { cutoffHz: 2200 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.selectionChanged());
  },

  /** Precision watch-bezel click for weight/rep steppers and dial scrubbing */
  async detent() {
    playTransientClick({ freq: 3100, q: 4.2, duration: 0.0045, gain: 0.026 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.selectionChanged());
  },

  /** Solid mechanical latch when holding to drag-reorder an exercise */
  async reorderGrab() {
    playTransientClick({ freq: 1450, q: 2.5, duration: 0.007, gain: 0.036 });
    playHarmonic([{ freq: 210, freqEnd: 300, duration: 0.026, gain: 0.028, type: 'triangle' }], { cutoffHz: 1600 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.impact({ style: ImpactStyle.Medium }));
  },

  /** Magnetic slot ratchet tick when crossing another card during drag reorder */
  async reorderStep() {
    playTransientClick({ freq: 2700, q: 4.0, duration: 0.005, gain: 0.03 });
    playHarmonic([{ freq: 540, duration: 0.012, gain: 0.018, type: 'sine' }], { cutoffHz: 2400 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.selectionChanged());
  },

  /** Positive confirmation cue */
  async success() {
    playHarmonic([
      { freq: 523.25, duration: 0.06, gain: 0.034, type: 'sine' },
      { freq: 659.25, delay: 0.048, duration: 0.09, gain: 0.038, type: 'sine' },
    ], { cutoffHz: 2600 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.notification({ type: NotificationType.Success }));
  },

  /** Signature lock-in click + fifth harmonic when a workout set is completed */
  async setComplete() {
    playTransientClick({ freq: 1850, q: 2.4, duration: 0.006, gain: 0.036 });
    playHarmonic([
      { freq: 587.33, duration: 0.045, gain: 0.036, type: 'triangle' },
      { freq: 880.0, delay: 0.028, duration: 0.085, gain: 0.038, type: 'sine' },
    ], { cutoffHz: 2600 });
    if (!canTriggerHaptics()) return;
    await runSafe(async () => {
      await Haptics.impact({ style: ImpactStyle.Light });
      setTimeout(() => {
        if (canTriggerHaptics()) {
          Haptics.selectionChanged().catch(() => {});
        }
      }, 45);
    });
  },

  /** Personal Record milestone arpeggio & 3-beat tactile haptic crescendo */
  async pr() {
    playTransientClick({ freq: 2200, q: 3.0, duration: 0.006, gain: 0.034 });
    playHarmonic([
      { freq: 587.33, duration: 0.06, gain: 0.038, type: 'sine' },
      { freq: 739.99, delay: 0.048, duration: 0.065, gain: 0.038, type: 'sine' },
      { freq: 880.0, delay: 0.096, duration: 0.07, gain: 0.04, type: 'sine' },
      { freq: 1174.66, delay: 0.145, duration: 0.14, gain: 0.042, type: 'sine' },
    ], { cutoffHz: 3200 });
    if (!canTriggerHaptics()) return;
    await runSafe(async () => {
      await Haptics.impact({ style: ImpactStyle.Medium });
      setTimeout(() => {
        if (canTriggerHaptics()) {
          Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
        }
      }, 75);
      setTimeout(() => {
        if (canTriggerHaptics()) {
          Haptics.notification({ type: NotificationType.Success }).catch(() => {});
        }
      }, 165);
    });
  },

  /** Restrained downward brush when undoing an action */
  async undo() {
    playHarmonic([
      { freq: 480, freqEnd: 320, duration: 0.042, gain: 0.026, type: 'sine' },
    ], { cutoffHz: 1800 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.impact({ style: ImpactStyle.Light }));
  },

  /** Muted double woodblock tap for guardrail warnings */
  async warning() {
    playHarmonic([
      { freq: 340, freqEnd: 300, duration: 0.03, gain: 0.032, type: 'triangle' },
      { freq: 300, freqEnd: 260, delay: 0.05, duration: 0.035, gain: 0.028, type: 'triangle' },
    ], { cutoffHz: 1500 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.notification({ type: NotificationType.Warning }));
  },

  /** Low damped mechanical clunk for delete/discard confirmations */
  async destructive() {
    playHarmonic([
      { freq: 190, freqEnd: 115, duration: 0.055, gain: 0.038, type: 'triangle' },
    ], { cutoffHz: 1200 });
    if (!canTriggerHaptics()) return;
    await runSafe(() => Haptics.impact({ style: ImpactStyle.Medium }));
  },

  /** Warm resolving completion chord & crisp settle pulse when finishing a workout */
  async finish() {
    playTransientClick({ freq: 2000, q: 2.6, duration: 0.006, gain: 0.034 });
    playHarmonic([
      { freq: 523.25, duration: 0.09, gain: 0.038, type: 'sine' },
      { freq: 659.25, delay: 0.05, duration: 0.105, gain: 0.038, type: 'sine' },
      { freq: 783.99, delay: 0.10, duration: 0.125, gain: 0.038, type: 'sine' },
      { freq: 1174.66, delay: 0.155, duration: 0.17, gain: 0.036, type: 'sine' },
    ], { cutoffHz: 3000 });
    if (!canTriggerHaptics()) return;
    await runSafe(async () => {
      await Haptics.notification({ type: NotificationType.Success });
      setTimeout(() => {
        if (canTriggerHaptics()) {
          Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
        }
      }, 110);
    });
  },

  async workoutFinish() {
    return this.finish();
  },
};

export function triggerFeedback(event = 'tap') {
  const handler = feedback[event] || feedback.tap;
  return handler();
}
