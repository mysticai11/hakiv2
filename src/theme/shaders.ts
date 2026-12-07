/**
 * Skia v3 Graphite/Vulkan Surface Shaders (`AGENTS.md` §5)
 *
 * Implements premultiplied alpha output (`half4(rgb * a, a)`) + triangular dithering
 * on dark luminance ramps so 8-bit AMOLED panels show zero banding behind static or
 * gesture-focused anatomical stages.
 */

import { isSkiaGpuAvailable } from '../graphics/skiaGuard';

export const EDITORIAL_SURFACE_SKSL = `
uniform float2 u_resolution;
uniform float2 u_spot;
uniform float3 u_baseColor;
uniform float3 u_spotColor;
uniform float u_spotGain;
uniform float u_grainAmp;
uniform float u_paperStrength;
uniform float u_ripple;

float hash12(float2 p) {
  float3 p3 = fract(float3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

half4 main(float2 fragCoord) {
  float2 safeRes = max(u_resolution, float2(1.0, 1.0));
  float2 delta = (fragCoord - u_spot) / float2(safeRes.x * 0.54, safeRes.y * 0.34);
  float glow = exp(-dot(delta, delta) * 1.35) * u_spotGain;

  float n1 = hash12(fragCoord);
  float n2 = hash12(fragCoord + float2(17.3, 9.7));
  float triNoise = (n1 + n2 - 1.0) * u_grainAmp;

  // Laid cotton tooth active strictly when u_paperStrength > 0 (zero laid lines on Dark OLED)
  float fiber = (hash12(floor(fragCoord * 0.35)) - 0.5) * (u_grainAmp * 0.85) * u_paperStrength;
  float laid = (hash12(float2(0.0, floor(fragCoord.y * 0.45))) - 0.5) * (u_grainAmp * 0.35) * u_paperStrength;

  // Radial physics-driven ripple ring on milestones / log confirms
  float distNorm = length(fragCoord - u_spot) / max(1.0, min(safeRes.x, safeRes.y) * 0.85);
  float waveBand = exp(-pow((distNorm - u_ripple * 1.15) * 10.0, 2.0));
  float waveEnv = sin(clamp(u_ripple, 0.0, 1.0) * 3.1415926);
  float rippleBoost = waveBand * waveEnv * 0.055;

  float3 rgb = clamp(u_baseColor + u_spotColor * (glow + rippleBoost) + float3(triNoise + fiber + laid), 0.0, 1.0);
  half alpha = 1.0h;
  return half4(half3(rgb) * alpha, alpha);
}
`;

export type EditorialRuntimeEffect = unknown;

let cachedEffect: EditorialRuntimeEffect | null | undefined;

export function getEditorialSurfaceEffect(): EditorialRuntimeEffect | null {
  if (cachedEffect !== undefined) return cachedEffect;
  if (!isSkiaGpuAvailable()) {
    cachedEffect = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const skiaMod = require('react-native-skia') as {
      Skia?: {
        RuntimeEffect?: {
          Make?: (source: string) => EditorialRuntimeEffect | null;
        };
      };
    };
    cachedEffect = skiaMod.Skia?.RuntimeEffect?.Make?.(EDITORIAL_SURFACE_SKSL) ?? null;
  } catch {
    cachedEffect = null;
  }
  return cachedEffect;
}
