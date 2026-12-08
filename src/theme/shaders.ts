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

/**
 * Volumetric Cylindrical Relief & 1px Rim Shader for Carved Anatomy (`Q1`, `L13`):
 * Drives real-time Blinn-Phong key sweep + Fresnel rim light coupled at 120Hz to
 * continuous 3D turntable yaw and selected muscle height band.
 */
export const VOLUMETRIC_ANATOMY_SKSL = `
uniform shader image;
uniform float2 u_resolution;
uniform float u_yawRad;
uniform float u_isDark;
uniform float u_highlightY;
uniform float u_highlightMix;

half4 main(float2 fragCoord) {
  half4 tex = image.eval(fragCoord);
  float alpha = float(tex.a);
  if (alpha < 0.01) {
    return half4(0.0h);
  }

  float2 safeRes = max(u_resolution, float2(1.0, 1.0));
  float2 uv = fragCoord / safeRes;
  float3 base = float3(tex.rgb) / max(0.001, alpha);

  // Lift dark obsidian shadow planes slightly so unworked muscle geometry separates cleanly from ground
  float luma = dot(base, float3(0.299, 0.587, 0.114));
  float darkLift = u_isDark * (1.0 - smoothstep(0.08, 0.36, luma)) * 0.07;
  base = clamp(base + float3(darkLift), 0.0, 1.0);

  // Cylindrical anatomical surface normal + Fresnel rim silhouette
  float nx = clamp((uv.x - 0.5) * 2.1, -0.95, 0.95);
  float nz = sqrt(max(0.04, 1.0 - nx * nx));
  float ny = (uv.y - 0.34) * 0.32;
  float3 normal = normalize(float3(nx, ny, nz));

  float lx = sin(u_yawRad + 0.52) * 0.72;
  float ly = -0.44;
  float lz = cos(u_yawRad + 0.52) * 0.65 + 0.35;
  float3 lightDir = normalize(float3(lx, ly, lz));
  float3 viewDir = float3(0.0, 0.0, 1.0);
  float3 halfVec = normalize(lightDir + viewDir);

  float ndotl = max(0.0, dot(normal, lightDir));
  float keyGain = mix(0.86, 1.18, ndotl);
  float spec = pow(max(0.0, dot(normal, halfVec)), 28.0) * (u_isDark * 0.16 + 0.08);
  float fresnel = pow(1.0 - clamp(dot(normal, viewDir), 0.0, 1.0), 3.1);
  float rimAmt = fresnel * (u_isDark * 0.24 + 0.12);

  float bandDist = abs(uv.y - u_highlightY);
  float band = exp(-bandDist * bandDist * 28.0) * u_highlightMix;
  float focusGlow = band * (u_isDark * 0.11 + 0.05);

  float3 rimCol = u_isDark > 0.5 ? float3(0.94, 0.95, 0.98) : float3(1.0, 0.99, 0.97);
  float3 lit = clamp(base * keyGain + rimCol * (spec + rimAmt + focusGlow), 0.0, 1.0);
  return half4(half3(lit) * half(alpha), half(alpha));
}
`;

let cachedVolumetricEffect: EditorialRuntimeEffect | null | undefined;

export function getVolumetricAnatomyEffect(): EditorialRuntimeEffect | null {
  if (cachedVolumetricEffect !== undefined) return cachedVolumetricEffect;
  if (!isSkiaGpuAvailable()) {
    cachedVolumetricEffect = null;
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
    cachedVolumetricEffect = skiaMod.Skia?.RuntimeEffect?.Make?.(VOLUMETRIC_ANATOMY_SKSL) ?? null;
  } catch {
    cachedVolumetricEffect = null;
  }
  return cachedVolumetricEffect;
}

/**
 * GPU Circular Iris Reveal Shader (`AGENTS.md` §5, `B10`):
 * Radiates a circular aperture from tap `(u_origin)` with a crisp `1.5 dp` luminous rim,
 * triangular dithering, and premultiplied alpha output (`half4(rgb * a, a)`).
 */
export const THEME_IRIS_SKSL = `
uniform float2 u_origin;
uniform float u_radius;
uniform float u_opacity;
uniform float3 u_fillColor;
uniform float3 u_rimColor;

float hash12(float2 p) {
  float3 p3 = fract(float3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

half4 main(float2 fragCoord) {
  float d = length(fragCoord - u_origin);
  float inside = 1.0 - smoothstep(u_radius - 2.0, u_radius + 1.0, d);
  float rim = exp(-pow((d - u_radius) / 1.5, 2.0));

  float n1 = hash12(fragCoord);
  float n2 = hash12(fragCoord + float2(13.1, 7.9));
  float triNoise = (n1 + n2 - 1.0) * 0.008;

  float alpha = clamp((inside * 0.88 + rim * 0.95) * u_opacity, 0.0, 1.0);
  if (alpha < 0.002) {
    return half4(0.0h);
  }
  float3 rgb = clamp(mix(u_fillColor, u_rimColor, clamp(rim * 0.85, 0.0, 1.0)) + float3(triNoise), 0.0, 1.0);
  return half4(half3(rgb) * half(alpha), half(alpha));
}
`;

let cachedThemeIrisEffect: EditorialRuntimeEffect | null | undefined;

export function getThemeIrisEffect(): EditorialRuntimeEffect | null {
  if (cachedThemeIrisEffect !== undefined) return cachedThemeIrisEffect;
  if (!isSkiaGpuAvailable()) {
    cachedThemeIrisEffect = null;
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
    cachedThemeIrisEffect = skiaMod.Skia?.RuntimeEffect?.Make?.(THEME_IRIS_SKSL) ?? null;
  } catch {
    cachedThemeIrisEffect = null;
  }
  return cachedThemeIrisEffect;
}

