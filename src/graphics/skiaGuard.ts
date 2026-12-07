/**
 * Skia v3 GPU Availability Guard (Graphite + Vulkan 1.1, Android API 26+)
 *
 * Probes the native `RNSkiaModule` and JSI `SkiaApi.Typeface.MakeFromData` (v3 signature)
 * BEFORE calling `require('react-native-skia')`, so older Skia v2 Dev Client APKs, Web,
 * and test environments degrade cleanly without throwing `Typeface.ts` RedBox errors.
 *
 * Also ensures Skia's worklet custom serializable (`ReactNativeSkia`) and UI scheduler
 * (`__skiaScheduleOnUI`) are registered whenever `skiaTurbo.install()` initializes
 * `globalThis.SkiaApi` prior to `NativeSetup`.
 */

import { Platform, TurboModuleRegistry } from 'react-native';

let cachedSkiaAvailable: boolean | null = null;
let skiaWorkletBridgeInitialized = false;

interface SkiaWorkletHelpers {
  readonly isNativeObject: (value: unknown) => boolean;
  readonly box: (value: object) => { readonly unbox: () => object };
}

interface SkiaJsiHost {
  SkiaApi?: {
    Typeface?: { MakeFromData?: unknown };
    Surface?: { MakeOffscreen?: (w: number, h: number) => { dispose?: () => void } | null };
  };
  __skiaWorkletHelpers?: SkiaWorkletHelpers;
  __skiaScheduleOnUI?: (settle: () => void) => void;
}

function ensureSkiaWorkletBridge(host: SkiaJsiHost): void {
  if (skiaWorkletBridgeInitialized) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const worklets = require('react-native-worklets') as {
      registerCustomSerializable?: (data: {
        name: string;
        determine: (value: object) => value is object;
        pack: (value: object) => object;
        unpack: (packed: { unbox: () => object }) => object;
      }) => void;
      scheduleOnUI?: (fn: () => void) => void;
    };

    const helpers = host.__skiaWorkletHelpers;
    if (helpers && typeof worklets.registerCustomSerializable === 'function') {
      const determine = (value: object): value is object => {
        'worklet';
        return helpers.isNativeObject(value);
      };
      const pack = (value: object): { unbox: () => object } => {
        'worklet';
        return helpers.box(value);
      };
      const unpack = (packed: { unbox: () => object }): object => {
        'worklet';
        return packed.unbox();
      };
      worklets.registerCustomSerializable({
        name: 'ReactNativeSkia',
        determine,
        pack,
        unpack,
      });
    }

    if (!host.__skiaScheduleOnUI && typeof worklets.scheduleOnUI === 'function') {
      const runOnUI = worklets.scheduleOnUI;
      host.__skiaScheduleOnUI = (settle: () => void) => {
        runOnUI(() => {
          'worklet';
          settle();
        });
      };
    }

    skiaWorkletBridgeInitialized = true;
  } catch {
    // Test environments without react-native-worklets native runtime ignore bridge registration
  }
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

    // NativeSetup skips worklet custom serializable registration when `SkiaApi` was pre-installed
    // by our guard above; ensure `ReactNativeSkia` JSI boxing is always registered on Worklets.
    ensureSkiaWorkletBridge(host);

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
