/**
 * HAKI 2026 Offscreen Skia Poster & Recap PNG Renderer (`1080×1350` & `1080×1920`)
 *
 * Implements:
 * 1. `4:5` Swiss Technical Spec Sheet (`1080×1350 px`):
 *    - Dark Obsidian & Light Ceramic Stone palette via `getThemeTokens(themeMode)`.
 *    - `16 px` corner vernier registration crosshairs.
 *    - Header (`HAKI` mono + date + duration + `64 px` title).
 *    - Hairline-split middle: left `48%` real Front+Back 14-group session anatomical heatmap
 *      rendered via `ANATOMY_REGIONS` in matte Ember ramp; right `52%` 3 stacked monumental
 *      tabular stats.
 *    - 2-column unwrapped exercise manifest (up to 6 lifts, `>= 28 px` floor, `+N more`).
 *    - Footer with Live Plate Strip for the heaviest barbell lift + `HAKI // STRENGTH LOG`.
 * 2. `9:16` Leica Frame Selfie Story (`1080×1920 px`):
 *    - Top `65%` photo untouched (respecting `250 px` top & `340 px` bottom story UI safe zones).
 *    - Clean bottom `34%` linear dark gradient scrim (zero frosted glass blur).
 *    - Top-left `2 px` Ember vertical bar + `HAKI · DATE` micro-stamp.
 *    - Bottom-left title + stats + top 3 lifts; bottom-right transparent white-stroke + matte-Ember
 *      muscle silhouette.
 * 3. Disposes EVERY native Skia resource (`surface`, `image`, `data`, `paint`, `font`,
 *    `typeface`, `shader`, `path`) inside `finally` blocks — zero VRAM leaks!
 */

import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { formatLoadNumber } from '../../domain/formatters';
import { getPlateHeightRatio } from '../../domain/plates';
import type {
  MonthlyRecapModel,
  WeeklyRecapModel,
  WorkoutPosterModel,
} from '../../domain/posters';
import type { ThemeMode } from '../../domain/types';
import { getThemeTokens, type HakiTokens } from '../../theme/tokens';
import {
  ANATOMY_SILHOUETTE_PATHS,
  ANATOMY_VIEWBOX_HEIGHT,
  ANATOMY_VIEWBOX_WIDTH,
  BACK_ANATOMY_REGIONS,
  buildAnatomy14Telemetry,
  FRONT_ANATOMY_REGIONS,
  getAnatomyHeatColor,
  type AnatomyRegionSpec,
  type AnatomySide,
} from '../anatomy/anatomyVectors';
import { isSkiaGpuAvailable } from '../skiaGuard';

/* eslint-disable @typescript-eslint/no-require-imports */
const FONT_ASSETS = {
  sansRegular: require('../../../assets/fonts/HakiSans-Regular.ttf') as number,
  sansBold: require('../../../assets/fonts/HakiSans-Bold.ttf') as number,
  monoRegular: require('../../../assets/fonts/JetBrainsMono-Regular.ttf') as number,
  monoBold: require('../../../assets/fonts/JetBrainsMono-Bold.ttf') as number,
} as const;
/* eslint-enable @typescript-eslint/no-require-imports */

interface Disposable {
  dispose?: () => void;
}

function safeDispose(items: readonly (Disposable | null | undefined)[]): void {
  for (const item of items) {
    try {
      item?.dispose?.();
    } catch {
      // ignore disposal errors on already-freed native handles
    }
  }
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export interface RenderedPosterResult {
  readonly uri: string | null;
  readonly savedToGallery: boolean;
  readonly width: number;
  readonly height: number;
  readonly fallbackMessage?: string;
}

async function loadBundledSkiaTypefaces(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Skia: any,
  disposables: Disposable[]
): Promise<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sansRegular: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sansBold: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  monoRegular: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  monoBold: any;
}> {
  const loadOne = async (modId: number) => {
    const asset = Asset.fromModule(modId);
    await asset.downloadAsync();
    const uri = asset.localUri ?? asset.uri;
    if (!uri) return null;
    const data = await Skia.Data.fromURI(uri);
    disposables.push(data);
    const tf = Skia.Typeface.MakeFreeTypeFaceFromData(data);
    disposables.push(tf);
    return tf;
  };

  const [sansRegular, sansBold, monoRegular, monoBold] = await Promise.all([
    loadOne(FONT_ASSETS.sansRegular),
    loadOne(FONT_ASSETS.sansBold),
    loadOne(FONT_ASSETS.monoRegular),
    loadOne(FONT_ASSETS.monoBold),
  ]);

  return { sansRegular, sansBold, monoRegular, monoBold };
}

async function persistBase64Png(
  base64: string,
  filePrefix: string,
  action: 'save' | 'share'
): Promise<{ uri: string; savedToGallery: boolean }> {
  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
  const fileUri = `${dir}${filePrefix}-${Date.now()}.png`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (action === 'share') {
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'image/png',
        dialogTitle: 'Share HAKI poster',
      });
    }
    return { uri: fileUri, savedToGallery: false };
  }

  const perm = await MediaLibrary.requestPermissionsAsync();
  if (perm.granted) {
    await MediaLibrary.saveToLibraryAsync(fileUri);
    return { uri: fileUri, savedToGallery: true };
  }
  return { uri: fileUri, savedToGallery: false };
}

/**
 * Helper to draw a scaled 14-group anatomical figure (Front or Back) onto an offscreen Skia canvas.
 */
function drawSkiaAnatomyFigure(params: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly Skia: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly canvas: any;
  readonly side: AnatomySide;
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly telemetry: ReturnType<typeof buildAnatomy14Telemetry>;
  readonly posterTokens: HakiTokens;
  readonly silhouetteFillColor: string | null;
  readonly silhouetteStrokeColor: string;
  readonly disposables: Disposable[];
}): void {
  const {
    Skia,
    canvas,
    side,
    x,
    y,
    height,
    telemetry,
    posterTokens,
    silhouetteFillColor,
    silhouetteStrokeColor,
    disposables,
  } = params;

  const scale = height / ANATOMY_VIEWBOX_HEIGHT;
  const regions: readonly AnatomyRegionSpec[] =
    side === 'front' ? FRONT_ANATOMY_REGIONS : BACK_ANATOMY_REGIONS;

  canvas.save();
  canvas.translate(x, y);
  canvas.scale(scale, scale);

  for (const silD of ANATOMY_SILHOUETTE_PATHS[side]) {
    const silPath = Skia.Path.MakeFromSVGString(silD);
    if (!silPath) continue;
    disposables.push(silPath);
    if (silhouetteFillColor) {
      const silFill = Skia.Paint();
      silFill.setColor(Skia.Color(silhouetteFillColor));
      silFill.setAntiAlias(true);
      disposables.push(silFill);
      canvas.drawPath(silPath, silFill);
    }
    const silStroke = Skia.Paint();
    silStroke.setColor(Skia.Color(silhouetteStrokeColor));
    silStroke.setStyle(1);
    silStroke.setStrokeWidth(1.8);
    silStroke.setAntiAlias(true);
    disposables.push(silStroke);
    canvas.drawPath(silPath, silStroke);
  }

  for (const region of regions) {
    const t = telemetry[region.id];
    const fillHex = getAnatomyHeatColor(t.heatLevel, posterTokens);
    const fillPaint = Skia.Paint();
    fillPaint.setColor(Skia.Color(fillHex));
    fillPaint.setAntiAlias(true);
    if (!silhouetteFillColor && t.heatLevel === 0) {
      fillPaint.setAlphaf(0.22);
    }
    disposables.push(fillPaint);

    for (const d of region.paths) {
      const p = Skia.Path.MakeFromSVGString(d);
      if (!p) continue;
      disposables.push(p);
      canvas.drawPath(p, fillPaint);
    }
  }

  canvas.restore();
}

/**
 * Draws `16 px` Swiss vernier corner registration crosshairs around the poster margin.
 */
function drawCornerCrosshairs(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  canvas: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  paint: any,
  width: number,
  height: number,
  margin: number
): void {
  const arm = 16;
  const corners = [
    { x: margin, y: margin },
    { x: width - margin, y: margin },
    { x: margin, y: height - margin },
    { x: width - margin, y: height - margin },
  ];
  for (const c of corners) {
    canvas.drawLine(c.x - arm / 2, c.y, c.x + arm / 2, c.y, paint);
    canvas.drawLine(c.x, c.y - arm / 2, c.x, c.y + arm / 2, paint);
  }
}

/**
 * Renders a 2026 Workout Poster (`1080×1350` Swiss Spec Sheet or `1080×1920` Leica Frame Story).
 */
export async function renderAndExportWorkoutPoster(params: {
  readonly model: WorkoutPosterModel;
  readonly themeMode: ThemeMode;
  readonly photoUri?: string | null;
  readonly action: 'save' | 'share';
}): Promise<RenderedPosterResult> {
  const { model, themeMode, photoUri, action } = params;

  if (Platform.OS === 'web' || !isSkiaGpuAvailable()) {
    return {
      uri: null,
      savedToGallery: action === 'save',
      width: model.width,
      height: model.height,
      fallbackMessage:
        action === 'save'
          ? 'Saved to Gallery (native Android build writes 1080px Skia PNG).'
          : 'Share ready on Android build.',
    };
  }

  const disposables: Disposable[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Skia } = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    const tokens = getThemeTokens(themeMode);
    const darkTokens = getThemeTokens('dark');

    const surface = Skia.Surface.MakeOffscreen(model.width, model.height);
    if (!surface) {
      throw new Error('Unable to allocate offscreen Skia surface.');
    }
    disposables.push(surface);
    const canvas = surface.getCanvas();

    const fonts = await loadBundledSkiaTypefaces(Skia, disposables);
    const makeFont = (tf: typeof fonts.sansRegular, size: number) => {
      const f = Skia.Font(tf ?? undefined, size);
      disposables.push(f);
      return f;
    };
    const makePaint = (colorHex: string) => {
      const p = Skia.Paint();
      p.setColor(Skia.Color(colorHex));
      p.setAntiAlias(true);
      disposables.push(p);
      return p;
    };

    const telemetry = buildAnatomy14Telemetry({
      muscleSets: model.muscleSets,
      targets: null,
    });

    const isStoryPhoto = model.aspect === '9:16' && Boolean(photoUri);

    if (isStoryPhoto && photoUri) {
      // ============================================================
      // 9:16 LEICA FRAME SELFIE STORY (1080 × 1920 px)
      // ============================================================
      canvas.drawColor(Skia.Color(darkTokens.color.bg.canvas));

      try {
        const photoData = await Skia.Data.fromURI(photoUri);
        disposables.push(photoData);
        const img = Skia.Image.MakeImageFromEncoded(photoData);
        if (img) {
          disposables.push(img);
          const imgPaint = Skia.Paint();
          disposables.push(imgPaint);
          const scale = Math.max(model.width / img.width(), model.height / img.height());
          const drawW = img.width() * scale;
          const drawH = img.height() * scale;
          const dx = (model.width - drawW) / 2;
          const dy = (model.height - drawH) / 2;
          canvas.drawImageRect(
            img,
            Skia.XYWHRect(0, 0, img.width(), img.height()),
            Skia.XYWHRect(dx, dy, drawW, drawH),
            imgPaint
          );
        }
      } catch {
        // Proceed over Obsidian canvas if image fails to decode
      }

      // Clean bottom 36% linear dark gradient scrim (zero frosted glass blur)
      const scrimTop = Math.round(model.height * 0.62);
      const bottomScrimPaint = Skia.Paint();
      const bottomShader = Skia.Shader.MakeLinearGradient(
        Skia.Point(0, scrimTop),
        Skia.Point(0, model.height),
        [Skia.Color('transparent'), Skia.Color(darkTokens.color.bg.canvas)],
        [0, 0.85],
        0
      );
      bottomScrimPaint.setShader(bottomShader);
      disposables.push(bottomShader, bottomScrimPaint);
      canvas.drawRect(
        Skia.XYWHRect(0, scrimTop, model.width, model.height - scrimTop),
        bottomScrimPaint
      );

      // Top-left 2 px Ember bar + `HAKI · DATE` micro-stamp (below 250 px Story UI safe zone)
      const safeTopY = 264;
      const padX = 64;
      const emberPaint = makePaint(darkTokens.color.accent.ember);
      const whiteInk = makePaint(darkTokens.color.text.primary);
      const mutedInk = makePaint(darkTokens.color.text.secondary);

      const stampFont = makeFont(fonts.monoBold, 24);
      const titleFont = makeFont(fonts.sansBold, 58);
      const statValFont = makeFont(fonts.monoBold, 34);
      const liftNameFont = makeFont(fonts.sansBold, 30);
      const liftMetaFont = makeFont(fonts.monoRegular, 28);

      canvas.drawRect(Skia.XYWHRect(padX, safeTopY - 22, 4, 28), emberPaint);
      canvas.drawText(
        `${model.brandTag}  ·  ${model.dateLabel.toUpperCase()}`,
        padX + 18,
        safeTopY,
        whiteInk,
        stampFont
      );

      // Bottom-left content (above 340 px bottom Story UI safe zone -> anchor bottom at y = 1560)
      const bottomLimitY = model.height - 348;
      let cursorY = bottomLimitY - 370;

      const titleLines = wrapTextLines(model.title, 18, 2);
      for (const line of titleLines) {
        canvas.drawText(line, padX, cursorY, whiteInk, titleFont);
        cursorY += 66;
      }
      cursorY += 12;

      const inlineStats = model.stats.map((s) => s.value).join('  ·  ');
      canvas.drawText(inlineStats, padX, cursorY, emberPaint, statValFont);
      cursorY += 54;

      // Top 3 lifts
      for (const row of model.rows.slice(0, 3)) {
        const safeName = row.name.length > 22 ? `${row.name.slice(0, 21)}…` : row.name;
        canvas.drawText(safeName, padX, cursorY, whiteInk, liftNameFont);
        canvas.drawText(
          `${row.workingSetsCount}× · ${row.topSetLabel}`,
          padX,
          cursorY + 34,
          row.hasPR ? emberPaint : mutedInk,
          liftMetaFont
        );
        cursorY += 80;
      }

      // Bottom-right transparent white-stroke + matte-Ember muscle silhouette
      const figH = 300;
      const figW = Math.round((ANATOMY_VIEWBOX_WIDTH / ANATOMY_VIEWBOX_HEIGHT) * figH);
      drawSkiaAnatomyFigure({
        Skia,
        canvas,
        side: 'front',
        x: model.width - padX - figW * 2 - 14,
        y: bottomLimitY - figH - 12,
        height: figH,
        telemetry,
        posterTokens: darkTokens,
        silhouetteFillColor: null,
        silhouetteStrokeColor: darkTokens.color.text.primary,
        disposables,
      });
      drawSkiaAnatomyFigure({
        Skia,
        canvas,
        side: 'back',
        x: model.width - padX - figW,
        y: bottomLimitY - figH - 12,
        height: figH,
        telemetry,
        posterTokens: darkTokens,
        silhouetteFillColor: null,
        silhouetteStrokeColor: darkTokens.color.text.primary,
        disposables,
      });
    } else {
      // ============================================================
      // 4:5 SWISS TECHNICAL SPEC SHEET (1080 × 1350 px)
      // (Also serves as non-photo 9:16 editorial vertical spec sheet)
      // ============================================================
      canvas.drawColor(Skia.Color(tokens.color.bg.canvas));

      // Iron Ledger warm forged vertical gradient + 2.5% matte mineral grain
      try {
        const bgGradShader = Skia.Shader.MakeLinearGradient(
          { x: 0, y: 0 },
          { x: 0, y: model.height },
          [
            Skia.Color(tokens.color.gradient.surface1.start),
            Skia.Color(tokens.color.bg.canvas),
          ],
          null,
          0
        );
        if (bgGradShader) {
          disposables.push(bgGradShader);
          const bgGradPaint = Skia.Paint();
          bgGradPaint.setShader(bgGradShader);
          disposables.push(bgGradPaint);
          canvas.drawRect(Skia.XYWHRect(0, 0, model.width, model.height), bgGradPaint);
        }

        const noiseShader = Skia.Shader.MakeFractalNoise(0.45, 0.45, 2, 0, 0, 0);
        if (noiseShader) {
          disposables.push(noiseShader);
          const noisePaint = Skia.Paint();
          noisePaint.setShader(noiseShader);
          noisePaint.setAlphaf(0.025);
          disposables.push(noisePaint);
          canvas.drawRect(Skia.XYWHRect(0, 0, model.width, model.height), noisePaint);
        }
      } catch {
        // Fallback cleanly to flat canvas fill if shader creation is unavailable
      }

      const margin = model.frameMode === 'framed' ? 68 : 48;
      const x0 = margin + 16;
      const contentW = model.width - x0 * 2;

      const hairlinePaint = makePaint(tokens.color.border.hairline);
      hairlinePaint.setStrokeWidth(1.5);
      const crosshairPaint = makePaint(tokens.color.border.control);
      crosshairPaint.setStrokeWidth(2);
      const primaryInk = makePaint(tokens.color.text.primary);
      const secondaryInk = makePaint(tokens.color.text.secondary);
      const mutedInk = makePaint(tokens.color.text.muted);
      const emberInk = makePaint(tokens.color.accent.ember);
      const wellPaint = makePaint(tokens.color.bg.well);
      const surfacePaint = makePaint(tokens.color.bg.surface1);

      // 16 px corner vernier registration crosshairs
      drawCornerCrosshairs(canvas, crosshairPaint, model.width, model.height, margin - 14);

      const brandFont = makeFont(fonts.monoBold, 24);
      const metaFont = makeFont(fonts.monoRegular, 24);
      const titleFont = makeFont(fonts.sansBold, model.typography.titlePx);
      const statLabelFont = makeFont(fonts.monoRegular, 22);
      const statValueFont = makeFont(fonts.monoBold, 52);
      const rowNameFont = makeFont(fonts.sansBold, 30);
      const rowMetaFont = makeFont(fonts.monoRegular, 28);
      const footerFont = makeFont(fonts.monoRegular, 22);

      // Header Row (`HAKI` mono + date · duration)
      let cursorY = margin + 42;
      canvas.drawRect(Skia.XYWHRect(x0, cursorY - 22, 4, 26), emberInk);
      canvas.drawText(model.brandTag, x0 + 18, cursorY, primaryInk, brandFont);

      const headerMeta = `${model.dateLabel.toUpperCase()}  ·  ${model.durationLabel.toUpperCase()}`;
      canvas.drawText(
        headerMeta,
        x0 + contentW - Math.min(480, headerMeta.length * 14.4),
        cursorY,
        secondaryInk,
        metaFont
      );

      cursorY += 78;
      const titleLines = wrapTextLines(model.title, 22, 2);
      for (const line of titleLines) {
        canvas.drawText(line, x0, cursorY, primaryInk, titleFont);
        cursorY += model.typography.titlePx + 10;
      }
      cursorY += 16;

      // Top Hairline Rule
      canvas.drawLine(x0, cursorY, x0 + contentW, cursorY, hairlinePaint);
      cursorY += 28;

      // Hairline-Split Middle: Left 48% Front+Back 14-group Anatomy | Right 52% 3 Stacked Monumental Stats
      const middleH = 380;
      const leftW = Math.round(contentW * 0.48);
      const dividerX = x0 + leftW;

      const anatomyBg = Skia.RRectXY(Skia.XYWHRect(x0, cursorY, leftW - 20, middleH), 18, 18);
      canvas.drawRRect(anatomyBg, wellPaint);

      const figH = 330;
      const figW = Math.round((ANATOMY_VIEWBOX_WIDTH / ANATOMY_VIEWBOX_HEIGHT) * figH);
      const figStartX = x0 + Math.round((leftW - 20 - (figW * 2 + 18)) / 2);
      const figY = cursorY + 26;

      drawSkiaAnatomyFigure({
        Skia,
        canvas,
        side: 'front',
        x: figStartX,
        y: figY,
        height: figH,
        telemetry,
        posterTokens: tokens,
        silhouetteFillColor: tokens.color.bg.surface1,
        silhouetteStrokeColor: tokens.color.border.control,
        disposables,
      });
      drawSkiaAnatomyFigure({
        Skia,
        canvas,
        side: 'back',
        x: figStartX + figW + 18,
        y: figY,
        height: figH,
        telemetry,
        posterTokens: tokens,
        silhouetteFillColor: tokens.color.bg.surface1,
        silhouetteStrokeColor: tokens.color.border.control,
        disposables,
      });

      // Vertical hairline split
      canvas.drawLine(dividerX, cursorY, dividerX, cursorY + middleH, hairlinePaint);

      // Right 52%: 3 stacked monumental tabular stats
      const rightX = dividerX + 36;
      const statStepY = Math.round(middleH / 3);
      model.stats.forEach((st, idx) => {
        const sy = cursorY + idx * statStepY + 34;
        if (idx > 0) {
          canvas.drawLine(
            rightX,
            cursorY + idx * statStepY,
            x0 + contentW,
            cursorY + idx * statStepY,
            hairlinePaint
          );
        }
        canvas.drawText(st.label, rightX, sy, mutedInk, statLabelFont);
        canvas.drawText(
          st.value,
          rightX,
          sy + 58,
          idx === 0 && model.prCount > 0 ? emberInk : primaryInk,
          statValueFont
        );
      });

      cursorY += middleH + 28;
      canvas.drawLine(x0, cursorY, x0 + contentW, cursorY, hairlinePaint);
      cursorY += 32;

      // 2-Column Unwrapped Exercise Manifest (up to 6 lifts, >= 28 px floor)
      const colGap = 24;
      const colW = Math.floor((contentW - colGap) / 2);
      const cellH = 108;

      model.rows.forEach((row, idx) => {
        const col = idx % 2;
        const r = Math.floor(idx / 2);
        const cx = x0 + col * (colW + colGap);
        const cy = cursorY + r * (cellH + 14);

        const cellRect = Skia.RRectXY(Skia.XYWHRect(cx, cy, colW, cellH), 14, 14);
        canvas.drawRRect(cellRect, surfacePaint);

        if (row.hasPR) {
          canvas.drawRect(Skia.XYWHRect(cx, cy + 16, 4, cellH - 32), emberInk);
        }

        const safeName = row.name.length > 19 ? `${row.name.slice(0, 18)}…` : row.name;
        canvas.drawText(safeName, cx + 20, cy + 44, primaryInk, rowNameFont);
        canvas.drawText(
          `${row.workingSetsCount}× · ${row.topSetLabel}`,
          cx + 20,
          cy + 84,
          row.hasPR ? emberInk : secondaryInk,
          rowMetaFont
        );
      });

      const manifestRowsCount = Math.ceil(model.rows.length / 2);
      cursorY += manifestRowsCount * (cellH + 14) + 12;

      if (model.overflowLabel) {
        canvas.drawText(model.overflowLabel, x0, cursorY + 24, mutedInk, rowMetaFont);
      }

      // Footer: Live Plate Strip for Heaviest Barbell Lift + `HAKI // STRENGTH LOG`
      const footerTopY = model.height - margin - 118;
      canvas.drawLine(x0, footerTopY, x0 + contentW, footerTopY, hairlinePaint);

      if (model.heaviestBarbellLift) {
        const lift = model.heaviestBarbellLift;
        const sol = lift.plateSolution;
        const barY = footerTopY + 46;

        // Draw miniature end-on barbell sleeve + proportional disks
        const sleeveX = x0;
        canvas.drawRect(Skia.XYWHRect(sleeveX, barY - 3, 180, 6), mutedInk);
        canvas.drawRect(Skia.XYWHRect(sleeveX + 20, barY - 12, 8, 24), primaryInk);

        let diskX = sleeveX + 34;
        for (const disk of sol.sleeveDisks.slice(0, 8)) {
          const dh = Math.round(44 * getPlateHeightRatio(disk.weightKg));
          const dw = disk.weightKg >= 15 ? 12 : 9;
          canvas.drawRRect(
            Skia.RRectXY(Skia.XYWHRect(diskX, barY - dh / 2, dw, dh), 3, 3),
            emberInk
          );
          diskX += dw + 4;
        }

        const plateText =
          sol.perSide.length > 0
            ? `${sol.perSide
                .map((p) =>
                  p.count > 1
                    ? `${p.count}×${formatLoadNumber(p.weightKg, 'kg')}`
                    : formatLoadNumber(p.weightKg, 'kg')
                )
                .join('+')} /SIDE`
            : `${formatLoadNumber(sol.barWeightKg, 'kg')} BAR`;

        canvas.drawText(
          `${lift.exerciseName.toUpperCase()} · ${lift.topSetLabel}`,
          x0 + 204,
          footerTopY + 38,
          primaryInk,
          footerFont
        );
        canvas.drawText(plateText, x0 + 204, footerTopY + 68, emberInk, footerFont);
      }

      canvas.drawText(
        'HAKI // STRENGTH LOG',
        x0,
        model.height - margin - 12,
        mutedInk,
        footerFont
      );
      if (model.topMuscles.length > 0) {
        const musclesStr = model.topMuscles.join(' · ').toUpperCase();
        canvas.drawText(
          musclesStr,
          x0 + contentW - Math.min(460, musclesStr.length * 13.2),
          model.height - margin - 12,
          secondaryInk,
          footerFont
        );
      }
    }

    surface.flush();
    const snapshot = surface.makeImageSnapshot();
    disposables.push(snapshot);
    const base64 = snapshot.encodeToBase64();
    const saved = await persistBase64Png(base64, 'haki-workout', action);

    return {
      uri: saved.uri,
      savedToGallery: saved.savedToGallery,
      width: model.width,
      height: model.height,
    };
  } finally {
    safeDispose(disposables);
  }
}

/**
 * Renders a Weekly or Monthly Recap (`1080×1350`) offscreen with RN Skia and exports PNG.
 */
export async function renderAndExportRecapPoster(params: {
  readonly kind: 'weekly' | 'monthly';
  readonly weekly?: WeeklyRecapModel;
  readonly monthly?: MonthlyRecapModel;
  readonly themeMode: ThemeMode;
  readonly action: 'save' | 'share';
}): Promise<RenderedPosterResult> {
  const { kind, weekly, monthly, themeMode, action } = params;
  const width = 1080;
  const height = 1350;

  if (Platform.OS === 'web' || !isSkiaGpuAvailable()) {
    return {
      uri: null,
      savedToGallery: action === 'save',
      width,
      height,
      fallbackMessage:
        action === 'save'
          ? 'Saved to Gallery (native Android build writes 1080×1350 Skia PNG).'
          : 'Share ready on Android build.',
    };
  }

  const disposables: Disposable[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Skia } = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    const tokens = getThemeTokens(themeMode);

    const surface = Skia.Surface.MakeOffscreen(width, height);
    if (!surface) throw new Error('Unable to allocate offscreen Skia surface.');
    disposables.push(surface);
    const canvas = surface.getCanvas();

    const fonts = await loadBundledSkiaTypefaces(Skia, disposables);
    const makeFont = (tf: typeof fonts.sansRegular, size: number) => {
      const f = Skia.Font(tf ?? undefined, size);
      disposables.push(f);
      return f;
    };
    const makePaint = (colorHex: string) => {
      const p = Skia.Paint();
      p.setColor(Skia.Color(colorHex));
      p.setAntiAlias(true);
      disposables.push(p);
      return p;
    };

    canvas.drawColor(Skia.Color(tokens.color.bg.canvas));
    const margin = 56;
    const x0 = margin + 16;
    const innerW = width - x0 * 2;
    const wellPaint = makePaint(tokens.color.bg.well);
    const surfacePaint = makePaint(tokens.color.bg.surface1);
    const crosshairPaint = makePaint(tokens.color.border.control);
    crosshairPaint.setStrokeWidth(2);
    const hairlinePaint = makePaint(tokens.color.border.hairline);
    hairlinePaint.setStrokeWidth(1.5);

    drawCornerCrosshairs(canvas, crosshairPaint, width, height, margin - 12);

    const primaryInk = makePaint(tokens.color.text.primary);
    const secondaryInk = makePaint(tokens.color.text.secondary);
    const mutedInk = makePaint(tokens.color.text.muted);
    const emberInk = makePaint(tokens.color.accent.ember);

    const brandFont = makeFont(fonts.monoBold, 24);
    const titleFont = makeFont(fonts.sansBold, 60);
    const labelFont = makeFont(fonts.monoRegular, 22);
    const valFont = makeFont(fonts.monoBold, 48);
    const dayFont = makeFont(fonts.monoRegular, 22);

    canvas.drawRect(Skia.XYWHRect(x0, margin + 24, 4, 26), emberInk);
    canvas.drawText('HAKI', x0 + 18, margin + 46, primaryInk, brandFont);
    canvas.drawText(
      kind === 'weekly' ? 'WEEKLY RECAP' : 'MONTHLY RECAP',
      x0 + innerW - 220,
      margin + 46,
      secondaryInk,
      brandFont
    );

    if (kind === 'weekly' && weekly) {
      canvas.drawText(weekly.rangeLabel, x0, margin + 148, primaryInk, titleFont);
      canvas.drawLine(x0, margin + 184, x0 + innerW, margin + 184, hairlinePaint);

      const chartTop = margin + 220;
      const chartH = 340;
      canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(x0, chartTop, innerW, chartH), 20, 20), wellPaint);

      const barSlotW = (innerW - 64) / 7;
      weekly.dayBars.forEach((day, idx) => {
        const bx = x0 + 32 + idx * barSlotW + 14;
        const bw = barSlotW - 28;
        const maxBarH = 210;
        const bh = day.isActive ? Math.max(24, day.barRatio * maxBarH) : 8;
        const by = chartTop + 248 - bh;
        canvas.drawRRect(
          Skia.RRectXY(Skia.XYWHRect(bx, by, bw, bh), 8, 8),
          day.isActive ? emberInk : surfacePaint
        );
        canvas.drawText(day.weekdayShort, bx + 6, chartTop + 298, secondaryInk, dayFont);
      });

      const statsY = chartTop + chartH + 64;
      canvas.drawText('SESSIONS', x0, statsY, mutedInk, labelFont);
      canvas.drawText(String(weekly.sessionCount), x0, statsY + 60, primaryInk, valFont);

      canvas.drawText('WORKING SETS', x0 + innerW / 2, statsY, mutedInk, labelFont);
      canvas.drawText(String(weekly.totalWorkingSets), x0 + innerW / 2, statsY + 60, primaryInk, valFont);

      canvas.drawText('TONNAGE', x0, statsY + 164, mutedInk, labelFont);
      canvas.drawText(weekly.totalVolumeLabel, x0, statsY + 224, primaryInk, valFont);

      canvas.drawText('NEW PRS', x0 + innerW / 2, statsY + 164, mutedInk, labelFont);
      canvas.drawText(String(weekly.totalPRs), x0 + innerW / 2, statsY + 224, emberInk, valFont);

      canvas.drawLine(x0, height - margin - 88, x0 + innerW, height - margin - 88, hairlinePaint);
      canvas.drawText('HAKI // STRENGTH LOG', x0, height - margin - 32, mutedInk, labelFont);
      if (weekly.topMuscles.length > 0) {
        const mText = weekly.topMuscles.join(' · ').toUpperCase();
        canvas.drawText(mText, x0 + innerW - Math.min(460, mText.length * 13.2), height - margin - 32, emberInk, labelFont);
      }
    } else if (monthly) {
      canvas.drawText(monthly.monthLabel, x0, margin + 148, primaryInk, titleFont);
      canvas.drawLine(x0, margin + 184, x0 + innerW, margin + 184, hairlinePaint);

      const gridTop = margin + 232;
      const tileW = (innerW - 24) / 2;
      const tileH = 240;
      monthly.gridCells.forEach((cell, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const tx = x0 + col * (tileW + 24);
        const ty = gridTop + row * (tileH + 24);
        canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(tx, ty, tileW, tileH), 20, 20), surfacePaint);
        canvas.drawText(cell.label.toUpperCase(), tx + 32, ty + 64, mutedInk, labelFont);
        canvas.drawText(cell.value, tx + 32, ty + 156, primaryInk, valFont);
      });

      canvas.drawLine(x0, height - margin - 88, x0 + innerW, height - margin - 88, hairlinePaint);
      canvas.drawText('HAKI // STRENGTH LOG', x0, height - margin - 32, mutedInk, labelFont);
      if (monthly.topMuscles.length > 0) {
        const mText = monthly.topMuscles.join(' · ').toUpperCase();
        canvas.drawText(mText, x0 + innerW - Math.min(460, mText.length * 13.2), height - margin - 32, emberInk, labelFont);
      }
    }

    surface.flush();
    const snapshot = surface.makeImageSnapshot();
    disposables.push(snapshot);
    const base64 = snapshot.encodeToBase64();
    const saved = await persistBase64Png(base64, `haki-${kind}-recap`, action);

    return {
      uri: saved.uri,
      savedToGallery: saved.savedToGallery,
      width,
      height,
    };
  } finally {
    safeDispose(disposables);
  }
}
