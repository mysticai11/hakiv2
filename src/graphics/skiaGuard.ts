/**
 * Skia v3 GPU Availability Guard (Graphite + Vulkan 1.1, Android API 26+)
 *
 * Probes the native `RNSkiaModule` and JSI `SkiaApi.Typeface.MakeFromData` (v3 signature)
 * BEFORE calling `require('react-native-skia')`, so older Skia v2 Dev Client APKs, Web,
 * and test environments degrade cleanly without throwing `Typeface.ts` RedBox errors.
 */

import { Platform, TurboModuleRegistry } from 'react-native';

let cachedSkiaAvailable: boolean | null = null;

interface SkiaJsiHost {
  SkiaApi?: {
    Typeface?: { MakeFromData?: unknown };
    Surface?: { MakeOffscreen?: (w: number, h: number) => { dispose?: () => void } | null };
  };
}

export function isSkiaGpuAvailable(): boolean {
  if (cachedSkiaAvailable !== null) return cachedSkiaAvailable;
  if (Platform.OS === 'web') {
    cachedSkiaAvailable = false;
    return false;
  }
  try {
    const host = globalThis as unknown as SkiaJsiHost;
    if (!host.SkiaApi) {
      const skiaTurbo = TurboModuleRegistry?.get?.('RNSkiaModule') as
        | { install?: () => boolean }
        | null
        | undefined;
      if (!skiaTurbo || typeof skiaTurbo.install !== 'function' || !skiaTurbo.install()) {
        cachedSkiaAvailable = false;
        return false;
      }
    }

    // Skia v3 replaced v2 `MakeFreeTypeFaceFromData` with `MakeFromData`.
    // Abort BEFORE importing `react-native-skia` if an older Dev Client APK lacks v3 JSI bindings.
    if (typeof host.SkiaApi?.Typeface?.MakeFromData !== 'function') {
      cachedSkiaAvailable = false;
      return false;
    }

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
