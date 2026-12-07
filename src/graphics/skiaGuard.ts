/**
 * Skia v3 GPU Availability Guard (Graphite + Vulkan 1.1, Android API 26+)
 *
 * Probes `react-native-skia` safely before mounting GPU canvases so Web preview,
 * test runners, and software environments degrade cleanly to `react-native-svg`.
 */

import { Platform } from 'react-native';

let cachedSkiaAvailable: boolean | null = null;

export function isSkiaGpuAvailable(): boolean {
  if (cachedSkiaAvailable !== null) return cachedSkiaAvailable;
  if (Platform.OS === 'web') {
    cachedSkiaAvailable = false;
    return false;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const skiaMod = require('react-native-skia') as {
      Skia?: {
        Surface?: {
          MakeOffscreen?: (w: number, h: number) => { dispose?: () => void } | null;
        };
      };
    };
    const probe = skiaMod.Skia?.Surface?.MakeOffscreen?.(4, 4);
    if (probe) {
      probe.dispose?.();
      cachedSkiaAvailable = true;
      return true;
    }
    cachedSkiaAvailable = false;
    return false;
  } catch {
    cachedSkiaAvailable = false;
    return false;
  }
}
