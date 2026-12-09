/**
 * HAKI Gym-Safe Native Audio Cue Controller (`expo-audio` + Web Audio Preview Fallback)
 *
 * - 3-step calibration: `off` (0.0×) | `subtle` (0.62×) | `crisp` (1.0×).
 * - Configured strictly with `playsInSilentMode: false` and `interruptionMode: 'mixWithOthers'`
 *   so tactile clicks NEVER pause or duck Spotify, Apple Music, or podcasts and obey silent mode.
 * - Uses tiny pre-bundled PCM `.wav` cues on Android/iOS (zero native rebuilds) and lightweight
 *   synthesized micro-impulses (peak ceiling <= 0.030) on web preview.
 */

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import confirmCueAsset from '../../assets/audio/confirm.wav';
import detentCueAsset from '../../assets/audio/detent.wav';
import plateClankCueAsset from '../../assets/audio/plate_clank.wav';
import restChimeAsset from '../../assets/audio/rest_chime.wav';
import sealCueAsset from '../../assets/audio/seal.wav';
import tickCueAsset from '../../assets/audio/tick.wav';
import type { SoundLevel } from '../domain/types';

export type { SoundLevel };
export type MechanicalDetentKind = 'tick' | 'light' | 'medium' | 'heavy' | 'success';
export type RigSoundKind =
  | 'plate_clank'
  | 'dumbbell_thud'
  | 'pin_clack'
  | 'chain_clink'
  | 'sled_slide'
  | 'kettlebell_thunk';

type NativeCueKey = 'tick' | 'detent' | 'confirm' | 'plate_clank' | 'seal' | 'rest_chime';

const NATIVE_CUE_ASSETS: Readonly<Record<NativeCueKey, number>> = {
  tick: tickCueAsset,
  detent: detentCueAsset,
  confirm: confirmCueAsset,
  plate_clank: plateClankCueAsset,
  seal: sealCueAsset,
  rest_chime: restChimeAsset,
};

const DETENT_THROTTLE_MS = 70;
const FAST_SPIN_THROTTLE_MS = 24;
const MAX_WEB_PEAK_GAIN = 0.03;

let currentSoundLevel: SoundLevel = 'subtle';
let audioModeConfigured = false;
const nativePlayers = new Map<NativeCueKey, AudioPlayer>();
let lastDetentAtMs = 0;
let lastRigSoundAtMs = 0;
let webAudioCtx: AudioContext | null = null;

function getLevelMultiplier(level: SoundLevel = currentSoundLevel): number {
  if (level === 'off') return 0;
  return level === 'crisp' ? 1.0 : 0.62;
}

export function setSoundLevel(level: SoundLevel): void {
  currentSoundLevel = level === 'off' || level === 'subtle' || level === 'crisp' ? level : 'subtle';
}

export function getSoundLevel(): SoundLevel {
  return currentSoundLevel;
}

export function setSoundEnabled(enabled: boolean): void {
  if (!enabled) {
    currentSoundLevel = 'off';
  } else if (currentSoundLevel === 'off') {
    currentSoundLevel = 'subtle';
  }
}

export function isSoundEnabled(): boolean {
  return currentSoundLevel !== 'off';
}

export function resetAudioCuePlayerForTest(): void {
  for (const player of nativePlayers.values()) {
    try {
      player.remove();
    } catch {
      // Ignore cleanup errors
    }
  }
  nativePlayers.clear();
  audioModeConfigured = false;
  lastDetentAtMs = 0;
  lastRigSoundAtMs = 0;
}

export async function configureAudioSession(): Promise<void> {
  if (audioModeConfigured || Platform.OS === 'web') return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
      shouldPlayInBackground: false,
    });
    audioModeConfigured = true;
  } catch {
    // Gracefully degrade on unsupported platforms
  }
}

function getWebAudioContext(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctx = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctx) return null;
  if (!webAudioCtx) {
    try {
      webAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (webAudioCtx.state === 'suspended') {
    void webAudioCtx.resume().catch(() => {});
  }
  return webAudioCtx;
}

function playWebSynthPulse(freqHz: number, durationSec: number, baseGain: number, level: SoundLevel): void {
  const mult = getLevelMultiplier(level);
  if (mult <= 0) return;
  const ctx = getWebAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = freqHz >= 800 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freqHz, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60, freqHz * 0.65), t + durationSec);
    const peak = Math.min(MAX_WEB_PEAK_GAIN, Math.max(0.0001, baseGain * mult));
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + durationSec + 0.004);
  } catch {
    // Silent fallback
  }
}

async function playNativeCue(key: NativeCueKey, baseVolume: number, levelOverride?: SoundLevel): Promise<void> {
  const effectiveLevel = levelOverride ?? currentSoundLevel;
  const mult = getLevelMultiplier(effectiveLevel);
  if (mult <= 0) return;

  if (Platform.OS === 'web') {
    if (key === 'tick') playWebSynthPulse(1450, 0.009, 0.022, effectiveLevel);
    else if (key === 'detent') playWebSynthPulse(920, 0.014, 0.025, effectiveLevel);
    else if (key === 'confirm') playWebSynthPulse(820, 0.022, 0.028, effectiveLevel);
    else if (key === 'plate_clank') playWebSynthPulse(420, 0.036, 0.028, effectiveLevel);
    else playWebSynthPulse(660, 0.14, 0.024, effectiveLevel);
    return;
  }

  await configureAudioSession();
  try {
    let player = nativePlayers.get(key);
    if (!player) {
      player = createAudioPlayer(NATIVE_CUE_ASSETS[key]);
      nativePlayers.set(key, player);
    }
    const targetVolume = Math.max(0, Math.min(1, baseVolume * mult));
    if ('volume' in player) {
      (player as unknown as { volume: number }).volume = targetVolume;
    }
    if (typeof player.seekTo === 'function') {
      await player.seekTo(0);
    }
    player.play();
  } catch {
    // Gracefully degrade if audio subsystem is unavailable
  }
}

export function playMechanicalDetent(
  kind: MechanicalDetentKind,
  options?: { readonly fastSpin?: boolean }
): void {
  if (currentSoundLevel === 'off') return;
  const now = Date.now();
  const minSpacing =
    kind === 'success'
      ? 0
      : options?.fastSpin && kind === 'tick'
        ? FAST_SPIN_THROTTLE_MS
        : DETENT_THROTTLE_MS;
  if (minSpacing > 0 && now - lastDetentAtMs < minSpacing) return;
  lastDetentAtMs = now;

  if (kind === 'tick') {
    void playNativeCue('tick', 0.35);
  } else if (kind === 'light') {
    void playNativeCue('detent', 0.42);
  } else if (kind === 'medium' || kind === 'heavy') {
    void playNativeCue('confirm', 0.5);
  } else {
    void playNativeCue('seal', 0.52);
  }
}

export function playSoundPreview(level: SoundLevel): void {
  if (level === 'off') return;
  void playNativeCue('detent', 0.46, level);
}

export function playRigSound(_kind: RigSoundKind, _weightKg?: number): void {
  if (currentSoundLevel === 'off') return;
  const now = Date.now();
  if (now - lastRigSoundAtMs < DETENT_THROTTLE_MS) return;
  lastRigSoundAtMs = now;
  void playNativeCue('plate_clank', 0.45);
}

export function playDumbbellClink(_weightKg = 25): void {
  playRigSound('dumbbell_thud', _weightKg);
}

export async function playRestCompleteCue(): Promise<void> {
  if (currentSoundLevel === 'off') return;
  await playNativeCue('rest_chime', 0.55);
}
