import React, { useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { isSkiaGpuAvailable } from '../../graphics/skiaGuard';
import { useTheme } from '../../theme/ThemeProvider';
import { webVerticalGradient } from '../../theme/tokens';

export type ForgedSurfaceVariant = 'surface1' | 'surface2' | 'ember';

export interface ForgedSurfaceProps {
  readonly variant?: ForgedSurfaceVariant;
  /**
   * GPU-Safe Showcase Budget (Guardrail #1):
   * Set `showcase` ONLY on hero/showcase cards (Today Hero card & Anatomy Atlas card).
   * Mounts Skia `LinearGradient` + `~2.5%` `FractalNoise` matte mineral grain on Native
   * (with `style={{ pointerEvents: 'none' }}` so taps never drop), and CSS gradient + subtle
   * mineral noise overlay on Web.
   *
   * Keep `showcase={false}` (default) for 2×2 tiles, keycaps, buttons, and repeated list rows
   * so ZERO Skia `<Canvas>` instances mount inside lists or keypads.
   */
  readonly showcase?: boolean;
  readonly radius?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

interface SkiaModules {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly Canvas: React.ComponentType<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly Rect: React.ComponentType<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly LinearGradient: React.ComponentType<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly FractalNoise: React.ComponentType<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly vec: (x: number, y: number) => any;
}

let cachedSkia: SkiaModules | null | undefined;
function getSkiaModules(): SkiaModules | null {
  if (cachedSkia !== undefined) return cachedSkia;
  if (!isSkiaGpuAvailable()) {
    cachedSkia = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@shopify/react-native-skia') as Partial<SkiaModules>;
    if (mod.Canvas && mod.Rect && mod.LinearGradient && mod.FractalNoise && mod.vec) {
      cachedSkia = {
        Canvas: mod.Canvas,
        Rect: mod.Rect,
        LinearGradient: mod.LinearGradient,
        FractalNoise: mod.FractalNoise,
        vec: mod.vec,
      };
      return cachedSkia;
    }
  } catch {
    // Graceful fallback to pure RN stepped surface
  }
  cachedSkia = null;
  return null;
}

// Inline SVG fractal noise tile encoded once for Web showcase cards (~2.5% opacity matte mineral grain)
const WEB_NOISE_BG_IMAGE =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

/**
 * `<ForgedSurface>` — Physical Materiality Primitive for Option 02 "Iron Ledger".
 *
 * - Renders warm vertical lighting gradient + `1 px` top specular sheen + layered contact/ambient
 *   `boxShadow` with zero perimeter gray borders.
 * - Showcase cards (`showcase={true}`): adds native Skia `LinearGradient` + `2.5%` `FractalNoise`
 *   mineral grain (or zero-cost CSS gradient + subtle noise on Web), strictly non-interactive
 *   (`style={{ pointerEvents: 'none' }}`).
 * - Standard tiles/controls (`showcase={false}`): zero Skia Canvas mounted (warm stepped fill +
 *   specular highlight + `boxShadow`, with zero-cost CSS vertical gradient on Web).
 */
export function ForgedSurface({
  variant = 'surface1',
  showcase = false,
  radius,
  style,
  children,
}: ForgedSurfaceProps): React.JSX.Element {
  const tokens = useTheme();
  const [dims, setDims] = useState({ width: 0, height: 0 });

  const resolvedRadius = radius ?? (showcase ? tokens.radius.hero : tokens.radius.card);
  const gradientPair =
    variant === 'ember'
      ? tokens.color.gradient.emberFill
      : variant === 'surface2'
        ? tokens.color.gradient.surface2
        : tokens.color.gradient.surface1;

  const fallbackBg =
    variant === 'ember'
      ? tokens.color.accent.emberFill
      : variant === 'surface2'
        ? tokens.color.bg.surface2
        : tokens.color.bg.surface1;

  const shadow = variant === 'ember' ? tokens.shadow.cta : tokens.shadow.surface;
  const specularTopColor =
    variant === 'ember' ? tokens.color.specular.ctaTop : tokens.color.specular.top;

  const skia = showcase && Platform.OS !== 'web' ? getSkiaModules() : null;

  const handleLayout = (e: LayoutChangeEvent): void => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    const h = Math.ceil(e.nativeEvent.layout.height);
    if (w !== dims.width || h !== dims.height) {
      setDims({ width: w, height: h });
    }
  };

  const webBgGradient = webVerticalGradient(gradientPair);

  return (
    <View
      onLayout={skia ? handleLayout : undefined}
      style={[
        styles.container,
        {
          backgroundColor: fallbackBg,
          borderRadius: resolvedRadius,
          boxShadow: shadow,
        },
        // Zero-cost CSS vertical lighting gradient on Web
        Platform.OS === 'web' && webBgGradient
          ? ({ backgroundImage: webBgGradient } as unknown as ViewStyle)
          : undefined,
        style,
      ]}
    >
      {/* Showcase Native Skia Layer: LinearGradient + ~2.5% FractalNoise matte mineral grain */}
      {skia && dims.width > 0 && dims.height > 0 && (
        <View style={[StyleSheet.absoluteFill, styles.clipLayer, { borderRadius: resolvedRadius }]}>
          <skia.Canvas style={StyleSheet.absoluteFill}>
            <skia.Rect x={0} y={0} width={dims.width} height={dims.height}>
              <skia.LinearGradient
                start={skia.vec(0, 0)}
                end={skia.vec(0, dims.height)}
                colors={[gradientPair.start, gradientPair.end]}
              />
            </skia.Rect>
            <skia.Rect x={0} y={0} width={dims.width} height={dims.height} opacity={0.025}>
              <skia.FractalNoise freqX={0.75} freqY={0.75} octaves={2} seed={7} />
            </skia.Rect>
          </skia.Canvas>
        </View>
      )}

      {/* Showcase Web Subtle Matte Mineral Grain (~2.5% opacity) */}
      {showcase && Platform.OS === 'web' && (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.clipLayer,
            styles.webGrain,
            { borderRadius: resolvedRadius },
            { backgroundImage: WEB_NOISE_BG_IMAGE } as unknown as ViewStyle,
          ]}
        />
      )}

      {/* Warm 1 px top specular sheen edge */}
      <View
        style={[
          styles.specularEdge,
          {
            backgroundColor: specularTopColor,
            left: Math.min(resolvedRadius, 14),
            right: Math.min(resolvedRadius, 14),
          },
        ]}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  clipLayer: {
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  webGrain: {
    opacity: 0.045,
  },
  specularEdge: {
    position: 'absolute',
    top: 0,
    height: 1,
    pointerEvents: 'none',
  },
});
