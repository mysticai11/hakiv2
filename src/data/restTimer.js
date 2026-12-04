/**
 * Timestamp-Anchored Rest Timer
 * Survives tab switches and screen lock by storing target endsAtMs.
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { nativeBridge } from './native.js';

const TIMER_KEY = 'haki_rest_timer_v2';
const NOTIF_ID = 1001;

class RestTimer {
  constructor() {
    this.isActive = false;
    this.isPaused = false;
    this.endsAtMs = null;
    this.durationSeconds = 90;
    this.pausedRemainingMs = 0;
    this.label = '';
    this.listeners = new Set();
    this._interval = null;
    this._restore();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    const snap = this.getState();
    this.listeners.forEach(fn => {
      try { fn(snap); } catch {}
    });
  }

  _persist() {
    try {
      if (typeof localStorage === 'undefined') return;
      if (!this.isActive) {
        localStorage.removeItem(TIMER_KEY);
      } else {
        localStorage.setItem(TIMER_KEY, JSON.stringify({
          isActive: this.isActive,
          isPaused: this.isPaused,
          endsAtMs: this.endsAtMs,
          durationSeconds: this.durationSeconds,
          pausedRemainingMs: this.pausedRemainingMs,
          label: this.label
        }));
      }
    } catch {}
  }

  _restore() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(TIMER_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data?.isActive) return;
      if (data.isPaused) {
        this.isActive = true;
        this.isPaused = true;
        this.durationSeconds = data.durationSeconds || 90;
        this.pausedRemainingMs = data.pausedRemainingMs || 0;
        this.label = data.label || '';
      } else if (data.endsAtMs && data.endsAtMs > Date.now()) {
        this.isActive = true;
        this.isPaused = false;
        this.endsAtMs = data.endsAtMs;
        this.durationSeconds = data.durationSeconds || 90;
        this.label = data.label || '';
        this._startInterval();
      } else {
        localStorage.removeItem(TIMER_KEY);
      }
    } catch {}
  }

  getRemainingSeconds() {
    if (!this.isActive) return 0;
    if (this.isPaused) return Math.max(0, Math.ceil(this.pausedRemainingMs / 1000));
    if (!this.endsAtMs) return 0;
    return Math.max(0, Math.ceil((this.endsAtMs - Date.now()) / 1000));
  }

  getState() {
    const remainingSeconds = this.getRemainingSeconds();
    const progressPct = this.durationSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((remainingSeconds / this.durationSeconds) * 100)))
      : 0;
    return {
      isActive: this.isActive,
      isPaused: this.isPaused,
      remainingSeconds,
      durationSeconds: this.durationSeconds,
      progressPct,
      label: this.label
    };
  }

  async _scheduleNotification(endsAtMs, label) {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        if (req.display !== 'granted') return;
      }
      await LocalNotifications.cancel({ notifications: [{ id: NOTIF_ID }] });
      await LocalNotifications.schedule({
        notifications: [{
          id: NOTIF_ID,
          title: 'Rest Complete',
          body: label ? `Ready for next set: ${label}` : 'Time for your next set.',
          schedule: { at: new Date(endsAtMs), allowWhileIdle: true },
        }]
      });
    } catch {}
  }

  async _cancelNotification() {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await LocalNotifications.cancel({ notifications: [{ id: NOTIF_ID }] });
    } catch {}
  }

  _playChime(force = false) {
    if (!force && nativeBridge.soundEnabled === false) return;
    try {
      const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
      setTimeout(() => {
        try { ctx.close(); } catch {}
      }, 600);
    } catch {}
  }

  playPreviewChime() {
    this._playChime(true);
  }

  _startInterval() {
    if (this._interval) clearInterval(this._interval);
    this._interval = setInterval(() => {
      const rem = this.getRemainingSeconds();
      if (rem <= 0 && !this.isPaused) {
        this._finish();
      } else {
        this._notify();
      }
    }, 500);
  }

  _finish() {
    if (this._interval) clearInterval(this._interval);
    this._interval = null;
    this.isActive = false;
    this.isPaused = false;
    this.endsAtMs = null;
    this._persist();
    this._playChime();
    this._notify();
  }

  start(seconds = 90, label = '') {
    const secs = Math.max(10, Math.min(600, Math.round(seconds)));
    this.isActive = true;
    this.isPaused = false;
    this.durationSeconds = secs;
    this.label = label;
    this.endsAtMs = Date.now() + secs * 1000;
    this._persist();
    this._startInterval();
    this._scheduleNotification(this.endsAtMs, label);
    this._notify();
  }

  adjust(deltaSeconds) {
    if (!this.isActive) return;
    if (this.isPaused) {
      this.pausedRemainingMs = Math.max(5000, this.pausedRemainingMs + deltaSeconds * 1000);
    } else {
      const nextEnd = Math.max(Date.now() + 5000, (this.endsAtMs || Date.now()) + deltaSeconds * 1000);
      this.endsAtMs = nextEnd;
      this.durationSeconds = Math.max(this.durationSeconds, Math.ceil((nextEnd - Date.now()) / 1000));
      this._scheduleNotification(nextEnd, this.label);
    }
    this._persist();
    this._notify();
  }

  togglePause() {
    if (!this.isActive) return;
    if (this.isPaused) {
      this.isPaused = false;
      this.endsAtMs = Date.now() + Math.max(1000, this.pausedRemainingMs);
      this._startInterval();
      this._scheduleNotification(this.endsAtMs, this.label);
    } else {
      this.pausedRemainingMs = Math.max(1000, (this.endsAtMs || Date.now()) - Date.now());
      this.isPaused = true;
      if (this._interval) clearInterval(this._interval);
      this._cancelNotification();
    }
    this._persist();
    this._notify();
  }

  skip() {
    if (this._interval) clearInterval(this._interval);
    this._interval = null;
    this.isActive = false;
    this.isPaused = false;
    this.endsAtMs = null;
    this._persist();
    this._cancelNotification();
    this._notify();
  }
}

export const restTimer = new RestTimer();
