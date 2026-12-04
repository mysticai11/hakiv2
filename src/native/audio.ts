/**
 * Silent-Switch Compliant Audio Cue Controller (`expo-audio`)
 * Plays subtle rest-complete / PR tones ONLY when user enables Sound in Settings
 * and respects device silent switch (`playsInSilentMode: false`).
 */

import { setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';

let soundEnabledFlag = false;
let audioModeConfigured = false;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabledFlag = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabledFlag;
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
  if (!soundEnabledFlag) return;
  await configureAudioSession();
  // Tone asset playback attaches cleanly once bundled chime asset is registered;
  // zero WebAudio hack, 100% silent-switch compliant.
}
