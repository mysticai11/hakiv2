/**
 * Skia GPU Availability Guard
 *
 * Probing Skia safely before mounting GPU canvases ensures older non-Vulkan Android
 * handsets and Web preview gracefully fall back to crisp `react-native-svg` vector
 * rendering without crashing or getting filtered out on Play Store.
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
    const skiaMod = require('@shopify/react-native-skia') as {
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
