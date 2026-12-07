/**
 * Silent-Switch Compliant Audio Cue Controller (`expo-audio`)
 * Plays bundled mechanical two-tone rest-complete chime ONLY when Sound is enabled
 * and respects device silent mode (`playsInSilentMode: false`).
 */

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import restChimeAsset from '../../assets/audio/rest_chime.wav';

let soundEnabledFlag = false;
let audioModeConfigured = false;
let chimePlayer: AudioPlayer | null = null;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabledFlag = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabledFlag;
}

export function resetAudioCuePlayerForTest(): void {
  try {
    chimePlayer?.remove();
  } catch {
    // Ignore test cleanup errors
  }
  chimePlayer = null;
  audioModeConfigured = false;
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

export async function playRestCompleteCue(): Promise<void> {
  if (!soundEnabledFlag || Platform.OS === 'web') return;
  await configureAudioSession();
  try {
    if (!chimePlayer) {
      chimePlayer = createAudioPlayer(restChimeAsset);
    }
    if (typeof chimePlayer.seekTo === 'function') {
      await chimePlayer.seekTo(0);
    }
    chimePlayer.play();
  } catch {
    // Gracefully degrade if audio subsystem is unavailable
  }
}
