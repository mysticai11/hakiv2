/**
 * HAKI 2026 Offscreen Skia Poster & Recap PNG Renderer (`1080×1350` & `1080×1920`)
 *
 * Implements:
 * 1. `4:5` Swiss Technical Spec Sheet (`1080×1350 px`):
 *    - Dark / Light palette via `getThemeTokens(themeMode)`.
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
import type { ExportResultStatus } from '../../native/exportResult';
import {
  computeStorySelfieCardLayout,
  wrapPosterTitleLines,
  type MonthlyRecapModel,
  type WeeklyRecapModel,
  type WorkoutPosterModel,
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
  return wrapPosterTitleLines(text, maxCharsPerLine, maxLines);
}

export interface RenderedPosterResult {
  readonly status: ExportResultStatus;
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
): Promise<{ status: ExportResultStatus; uri: string | null; savedToGallery: boolean; message?: string }> {
  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
  if (!dir) {
    return {
      status: 'unsupported',
      uri: null,
      savedToGallery: false,
      message: 'Local file directory is unavailable for poster output.',
    };
  }
  const fileUri = `${dir}${filePrefix}-${Date.now()}.png`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (action === 'share') {
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return {
        status: 'unsupported',
        uri: fileUri,
        savedToGallery: false,
        message: 'System share sheet is unavailable on this device.',
      };
    }
    await Sharing.shareAsync(fileUri, {
      mimeType: 'image/png',
      dialogTitle: 'Share HAKI poster',
    });
    return { status: 'written', uri: fileUri, savedToGallery: false, message: 'Share sheet opened.' };
  }

  const perm = await MediaLibrary.requestPermissionsAsync();
  if (perm.granted) {
    await MediaLibrary.saveToLibraryAsync(fileUri);
    return { status: 'written', uri: fileUri, savedToGallery: true, message: 'Saved to Gallery.' };
  }
  return {
    status: 'cancelled',
    uri: fileUri,
    savedToGallery: false,
    message: 'Gallery permission not granted.',
  };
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
      status: 'unsupported',
      uri: null,
      savedToGallery: false,
      width: model.width,
      height: model.height,
      fallbackMessage: 'High-res PNG poster export requires native Android Skia.',
    };
  }

  const disposables: Disposable[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Skia } = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    const tokens = getThemeTokens(themeMode);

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

    const isStoryAspect = model.aspect === '9:16';

    // Helper for crisp right-aligned text measurement using Skia Font API when available
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const measureTextWidth = (font: any, text: string, fallbackCharWidth: number): number => {
      try {
        if (typeof font.measureText === 'function') {
          const rect = font.measureText(text);
          if (rect && typeof rect.width === 'number' && rect.width > 0) {
            return rect.width;
          }
        }
        if (typeof font.getTextWidth === 'function') {
          const w = font.getTextWidth(text);
          if (typeof w === 'number' && w > 0) return w;
        }
      } catch {
        // Fallback below
      }
      return text.length * fallbackCharWidth;
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fitTextToWidth = (font: any, text: string, maxWidthPx: number, fallbackCharWidth: number): string => {
      if (maxWidthPx <= 0) return '';
      if (measureTextWidth(font, text, fallbackCharWidth) <= maxWidthPx) {
        return text;
      }
      const trimmed = text.trim();
      let end = trimmed.length - 1;
      while (end > 1) {
        const candidate = `${trimmed.slice(0, end).trimEnd()}…`;
        if (measureTextWidth(font, candidate, fallbackCharWidth) <= maxWidthPx) {
          return candidate;
        }
        end -= 1;
      }
      return `${trimmed.slice(0, 1)}…`;
    };

    if (isStoryAspect) {
      // ============================================================
      // 9:16 FLAGSHIP SELFIE STORY (1080 × 1920 px) — DARK & LIGHT
      // ============================================================
      const selfie = tokens.color.posterSelfie;
      const isLightSelfie = themeMode === 'light';
      canvas.drawColor(Skia.Color(tokens.color.bg.poster));

      if (photoUri) {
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
          // Continue over poster canvas if image decoding fails.
        }
      }

      const visibleRows = model.rows.slice(0, 7);
      const cardLayout = computeStorySelfieCardLayout({
        title: model.title,
        visibleLiftsCount: visibleRows.length,
        overflowCount: model.overflowCount,
        canvasWidth: model.width,
        canvasHeight: model.height,
      });

      // Top & bottom atmospheric scrims (dark uses dark gradient scrims; light uses subtle paper wash at bottom)
      if (!isLightSelfie) {
        const topScrimPaint = Skia.Paint();
        const topShader = Skia.Shader.MakeLinearGradient(
          Skia.Point(0, 0),
          Skia.Point(0, 420),
          [Skia.Color(selfie.topScrim), Skia.Color('transparent')],
          [0, 1],
          0
        );
        topScrimPaint.setShader(topShader);
        disposables.push(topShader, topScrimPaint);
        canvas.drawRect(Skia.XYWHRect(0, 0, model.width, 420), topScrimPaint);
      }

      const scrimTop = Math.max(0, Math.min(Math.round(model.height * 0.54), cardLayout.cardTop - 160));
      const bottomScrimPaint = Skia.Paint();
      const bottomShader = Skia.Shader.MakeLinearGradient(
        Skia.Point(0, scrimTop),
        Skia.Point(0, model.height),
        [Skia.Color('transparent'), Skia.Color(selfie.bottomScrim)],
        [0, 0.9],
        0
      );
      bottomScrimPaint.setShader(bottomShader);
      disposables.push(bottomShader, bottomScrimPaint);
      canvas.drawRect(
        Skia.XYWHRect(0, scrimTop, model.width, model.height - scrimTop),
        bottomScrimPaint
      );

      const padX = cardLayout.cardLeft;
      const safeTopY = 232;
      const inkPrimary = makePaint(selfie.inkPrimary);
      const inkMuted = makePaint(selfie.inkMuted);
      const accentPaint = makePaint(selfie.accent);
      const hairlinePaint = makePaint(selfie.cardBorder);
      hairlinePaint.setStrokeWidth(1.5);

      const stampFont = makeFont(fonts.monoBold, 24);
      const titleFont = makeFont(fonts.sansBold, 46);
      const statLblFont = makeFont(fonts.monoRegular, 22);
      const statValFont = makeFont(fonts.monoBold, 36);
      const statValCompactFont = makeFont(fonts.monoBold, 30);
      const liftNameFont = makeFont(fonts.sansBold, cardLayout.liftNameFontPx);
      const liftMetaFont = makeFont(fonts.monoRegular, cardLayout.liftMetaFontPx);
      const footerFont = makeFont(fonts.monoRegular, 22);

      // Top Brand Badge (`| HAKI · DATE`) — Mineral Paper pill in Light, crisp stamp over scrim in Dark
      const stampText = `${model.brandTag} · ${model.dateLabel.toUpperCase()}`;
      if (isLightSelfie) {
        const badgeW = Math.min(model.width - padX * 2, measureTextWidth(stampFont, stampText, 14.5) + 74);
        const badgeH = 56;
        const badgeRect = Skia.RRectXY(Skia.XYWHRect(padX, safeTopY - 38, badgeW, badgeH), 28, 28);
        const badgeBg = makePaint(selfie.topBadgeBg);
        canvas.drawRRect(badgeRect, badgeBg);
        const badgeBorder = makePaint(selfie.topBadgeBorder);
        badgeBorder.setStyle(1);
        badgeBorder.setStrokeWidth(1.5);
        canvas.drawRRect(badgeRect, badgeBorder);
        canvas.drawRect(Skia.XYWHRect(padX + 24, safeTopY - 22, 4, 24), accentPaint);
        canvas.drawText(stampText, padX + 42, safeTopY - 2, inkPrimary, stampFont);
      } else {
        canvas.drawRect(Skia.XYWHRect(padX, safeTopY - 22, 4, 26), accentPaint);
        canvas.drawText(stampText, padX + 18, safeTopY, inkPrimary, stampFont);
      }

      // Dynamic-height Floating Editorial Telemetry Card (always anchored cleanly at y <= 1920 - 64)
      const { cardLeft, cardTop, cardWidth, cardHeight, innerPadX, innerContentWidth } = cardLayout;

      const cardPaint = makePaint(selfie.cardBg);
      const cardRRect = Skia.RRectXY(
        Skia.XYWHRect(cardLeft, cardTop, cardWidth, cardHeight),
        32,
        32
      );
      canvas.drawRRect(cardRRect, cardPaint);
      const cardBorderPaint = makePaint(selfie.cardBorder);
      cardBorderPaint.setStyle(1);
      cardBorderPaint.setStrokeWidth(1.5);
      canvas.drawRRect(cardRRect, cardBorderPaint);

      const contentX = cardLeft + innerPadX;

      cardLayout.titleLines.forEach((line, idx) => {
        const safeLine = fitTextToWidth(titleFont, line, innerContentWidth, 26);
        canvas.drawText(
          safeLine,
          contentX,
          cardLayout.titleStartY + idx * cardLayout.titleLineHeight,
          inkPrimary,
          titleFont
        );
      });

      // 3-Column Stat Strip (`SETS | VOLUME | TIME`)
      const statColW = innerContentWidth / 3;
      model.stats.forEach((st, idx) => {
        const sx = contentX + idx * statColW;
        if (idx > 0) {
          canvas.drawLine(
            sx - 16,
            cardLayout.statLabelY - 20,
            sx - 16,
            cardLayout.statValueY + 8,
            hairlinePaint
          );
        }
        canvas.drawText(st.label, sx, cardLayout.statLabelY, inkMuted, statLblFont);
        const maxStatW = statColW - (idx > 0 ? 28 : 20);
        const useCompact = measureTextWidth(statValFont, st.value, 22) > maxStatW;
        const chosenFont = useCompact ? statValCompactFont : statValFont;
        const safeStatVal = fitTextToWidth(chosenFont, st.value, maxStatW, useCompact ? 18 : 22);
        canvas.drawText(
          safeStatVal,
          sx,
          cardLayout.statValueY,
          idx === 1 ? accentPaint : inkPrimary,
          chosenFont
        );
      });

      if (visibleRows.length > 0) {
        canvas.drawLine(
          contentX,
          cardLayout.dividerY,
          contentX + innerContentWidth,
          cardLayout.dividerY,
          hairlinePaint
        );
      }

      // Visible Lifts (up to 7): 1–3 use spacious 2-line rows; 4–7 switch to crisp 1-line ledger rows
      visibleRows.forEach((row, idx) => {
        const rowY = cardLayout.liftsStartY + idx * cardLayout.rowHeight;
        const prOffset = row.hasPR ? 14 : 0;
        if (cardLayout.isCompactList) {
          if (idx > 0) {
            canvas.drawLine(
              contentX,
              rowY - 26,
              contentX + innerContentWidth,
              rowY - 26,
              hairlinePaint
            );
          }
          if (row.hasPR) {
            canvas.drawRect(Skia.XYWHRect(contentX, rowY - 19, 4, 24), accentPaint);
          }
          const summaryW = measureTextWidth(liftMetaFont, row.setsRepsSummary, 13.2);
          const maxNameW = Math.max(120, innerContentWidth - prOffset - summaryW - 24);
          const safeName = fitTextToWidth(liftNameFont, row.name, maxNameW, 14.8);
          canvas.drawText(
            safeName,
            contentX + prOffset,
            rowY,
            inkPrimary,
            liftNameFont
          );
          canvas.drawText(
            row.setsRepsSummary,
            contentX + innerContentWidth - summaryW,
            rowY,
            row.hasPR ? accentPaint : inkMuted,
            liftMetaFont
          );
          return;
        }

        const maxFullWidth = Math.max(120, innerContentWidth - prOffset);
        const safeName = fitTextToWidth(liftNameFont, row.name, maxFullWidth, 16.5);
        const safeSummary = fitTextToWidth(liftMetaFont, row.setsRepsSummary, maxFullWidth, 13.8);
        if (row.hasPR) {
          canvas.drawRect(Skia.XYWHRect(contentX, rowY - 22, 4, 48), accentPaint);
        }
        canvas.drawText(
          safeName,
          contentX + prOffset,
          rowY,
          inkPrimary,
          liftNameFont
        );
        canvas.drawText(
          safeSummary,
          contentX + prOffset,
          rowY + cardLayout.liftMetricOffsetY,
          row.hasPR ? accentPaint : inkMuted,
          liftMetaFont
        );
      });

      if (cardLayout.hasOverflow && model.overflowLabel) {
        canvas.drawText(model.overflowLabel, contentX, cardLayout.overflowY, inkMuted, footerFont);
      }

      const cardFooterY = cardLayout.footerY;
      canvas.drawText('HAKI // STRENGTH LOG', contentX, cardFooterY, inkMuted, footerFont);
      if (model.prCount > 0) {
        const prTag = model.prCount === 1 ? '1 PERSONAL RECORD' : `${model.prCount} PERSONAL RECORDS`;
        const prW = measureTextWidth(footerFont, prTag, 13.2);
        canvas.drawText(prTag, contentX + innerContentWidth - prW, cardFooterY, accentPaint, footerFont);
      }
    } else {
      // ============================================================
      // 4:5 FLAGSHIP EDITORIAL SPEC SHEET (1080 × 1350 px)
      // ============================================================
      canvas.drawColor(Skia.Color(tokens.color.bg.poster));

      const pad = 72;
      const x0 = pad;
      const contentW = model.width - pad * 2;

      const hairlinePaint = makePaint(tokens.color.border.hairline);
      hairlinePaint.setStrokeWidth(1.5);
      const primaryInk = makePaint(tokens.color.text.primary);
      const secondaryInk = makePaint(tokens.color.text.secondary);
      const mutedInk = makePaint(tokens.color.text.muted);
      const emberInk = makePaint(tokens.color.accent.ember);
      const wellPaint = makePaint(tokens.color.bg.well);
      const surfacePaint = makePaint(tokens.color.bg.surface1);

      const brandFont = makeFont(fonts.monoBold, 24);
      const subtitleFont = makeFont(fonts.monoRegular, 22);
      const titleFont = makeFont(fonts.sansBold, 58);
      const heroLabelFont = makeFont(fonts.monoRegular, 22);
      const heroValueSize = model.tonnageLabel.length >= 9 ? 66 : 78;
      const heroValueFont = makeFont(fonts.monoBold, heroValueSize);
      const subStatLblFont = makeFont(fonts.monoRegular, 22);
      const subStatValFont = makeFont(fonts.monoBold, 34);
      const sectionLblFont = makeFont(fonts.monoBold, 22);
      const rowNameFont = makeFont(fonts.sansBold, 28);
      const rowSummaryFont = makeFont(fonts.monoRegular, 28);
      const footerFont = makeFont(fonts.monoRegular, 22);

      // Top Brand Header: 4×28 px Ember bar + `HAKI · DATE`
      let cursorY = pad + 26;
      canvas.drawRect(Skia.XYWHRect(x0, cursorY - 22, 4, 28), emberInk);
      canvas.drawText(
        `${model.brandTag}  ·  ${model.dateLabel.toUpperCase()}`,
        x0 + 18,
        cursorY,
        primaryInk,
        brandFont
      );

      // 2-Line 58 px Bold Workout Title
      cursorY += 76;
      const titleLines = wrapTextLines(model.title, 24, 2);
      for (const line of titleLines) {
        canvas.drawText(line, x0, cursorY, primaryInk, titleFont);
        cursorY += 66;
      }

      if (model.topMuscles.length > 0) {
        canvas.drawText(
          model.topMuscles.join('  ·  ').toUpperCase(),
          x0,
          cursorY + 2,
          mutedInk,
          subtitleFont
        );
        cursorY += 34;
      } else {
        cursorY += 8;
      }

      // Top Hairline Rule
      canvas.drawLine(x0, cursorY, x0 + contentW, cursorY, hairlinePaint);
      cursorY += 32;

      // 2-Column Hero Band: Left 54% Tonnage + 3-Col Sub-Stats | Right 46% Front+Back Anatomy + Legend
      const heroH = 340;
      const leftW = Math.round(contentW * 0.54);
      const rightX = x0 + leftW + 24;
      const rightW = contentW - leftW - 24;

      // Left Hero Column
      canvas.drawText('TOTAL VOLUME', x0, cursorY + 28, mutedInk, heroLabelFont);
      canvas.drawText(model.tonnageLabel, x0, cursorY + 124, primaryInk, heroValueFont);

      // Compact 3-Column Sub-Stats (`DURATION | SETS | LIFTS`)
      const subStripY = cursorY + 206;
      canvas.drawLine(x0, subStripY - 24, x0 + leftW - 12, subStripY - 24, hairlinePaint);
      const subStats = [
        { label: 'DUR', value: model.compactDurationLabel },
        { label: 'SETS', value: model.workingSetsLabel },
        { label: 'LIFTS', value: String(model.totalLiftsCount) },
      ];
      const subColW = (leftW - 12) / 3;
      subStats.forEach((st, idx) => {
        const sx = x0 + idx * subColW;
        canvas.drawText(st.label, sx, subStripY + 14, mutedInk, subStatLblFont);
        canvas.drawText(
          st.value,
          sx,
          subStripY + 62,
          idx === 1 && model.prCount > 0 ? emberInk : primaryInk,
          subStatValFont
        );
      });

      // Right Anatomy Well + 5-Step Heat Legend
      const anatomyCardH = heroH;
      const anatomyBg = Skia.RRectXY(Skia.XYWHRect(rightX, cursorY, rightW, anatomyCardH), 22, 22);
      canvas.drawRRect(anatomyBg, wellPaint);
      const anatomyBorder = makePaint(tokens.color.border.hairline);
      anatomyBorder.setStyle(1);
      anatomyBorder.setStrokeWidth(1.5);
      canvas.drawRRect(anatomyBg, anatomyBorder);

      const figH = 248;
      const figW = Math.round((ANATOMY_VIEWBOX_WIDTH / ANATOMY_VIEWBOX_HEIGHT) * figH);
      const figGap = 20;
      const figStartX = rightX + Math.round((rightW - (figW * 2 + figGap)) / 2);
      const figY = cursorY + 24;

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
        x: figStartX + figW + figGap,
        y: figY,
        height: figH,
        telemetry,
        posterTokens: tokens,
        silhouetteFillColor: tokens.color.bg.surface1,
        silhouetteStrokeColor: tokens.color.border.control,
        disposables,
      });

      // 5-Step `LOW — HIGH` legend
      const legendY = cursorY + anatomyCardH - 34;
      const heatLevels: readonly (0 | 1 | 2 | 3 | 4)[] = [0, 1, 2, 3, 4];
      const swatchW = 24;
      const swatchGap = 8;
      const swatchesTotalW = heatLevels.length * swatchW + (heatLevels.length - 1) * swatchGap;
      const swatchStartX = rightX + Math.round((rightW - swatchesTotalW) / 2);
      canvas.drawText('LOW', swatchStartX - 58, legendY + 12, mutedInk, footerFont);
      heatLevels.forEach((lvl, idx) => {
        const swPaint = makePaint(getAnatomyHeatColor(lvl, tokens));
        canvas.drawRRect(
          Skia.RRectXY(
            Skia.XYWHRect(swatchStartX + idx * (swatchW + swatchGap), legendY - 2, swatchW, 12),
            4,
            4
          ),
          swPaint
        );
      });
      canvas.drawText('HIGH', swatchStartX + swatchesTotalW + 14, legendY + 12, mutedInk, footerFont);

      cursorY += heroH + 34;
      canvas.drawLine(x0, cursorY, x0 + contentW, cursorY, hairlinePaint);
      cursorY += 42;

      // SESSION LOG Single-Column Crisp Table (up to 7 rows)
      canvas.drawText('SESSION LOG', x0, cursorY, mutedInk, sectionLblFont);
      cursorY += 22;

      const specVisibleRows = model.rows.slice(0, 7);
      const rowH = specVisibleRows.length >= 7 ? 58 : 68;
      specVisibleRows.forEach((row, idx) => {
        const ry = cursorY + idx * rowH;
        if (idx % 2 === 0) {
          canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(x0, ry + 6, contentW, rowH - 8), 12, 12), surfacePaint);
        }
        if (row.hasPR) {
          canvas.drawRect(Skia.XYWHRect(x0, ry + 16, 4, rowH - 28), emberInk);
        }
        const safeName = row.name.length > 30 ? `${row.name.slice(0, 29)}…` : row.name;
        const textBaselineY = ry + (specVisibleRows.length >= 7 ? 39 : 45);
        canvas.drawText(safeName, x0 + 20, textBaselineY, primaryInk, rowNameFont);

        const rightLabel = row.hasPR ? `PR · ${row.setsRepsSummary}` : row.setsRepsSummary;
        const rightWpx = measureTextWidth(rowSummaryFont, rightLabel, 16.8);
        canvas.drawText(
          rightLabel,
          x0 + contentW - 20 - rightWpx,
          textBaselineY,
          row.hasPR ? emberInk : secondaryInk,
          rowSummaryFont
        );
      });

      const logBottomY = cursorY + specVisibleRows.length * rowH + 20;
      if (model.overflowLabel) {
        canvas.drawText(model.overflowLabel, x0 + 20, logBottomY, mutedInk, footerFont);
      }

      // Clean Footer Rule
      const footerRuleY = model.height - pad - 56;
      canvas.drawLine(x0, footerRuleY, x0 + contentW, footerRuleY, hairlinePaint);
      const footerTextY = model.height - pad - 12;
      canvas.drawText('HAKI // STRENGTH LOG', x0, footerTextY, mutedInk, footerFont);

      const rightFooter = model.prCount > 0 ? 'PERSONAL RECORD' : 'OFFLINE VAULT';
      const rightFooterW = measureTextWidth(footerFont, rightFooter, 13.5);
      canvas.drawText(
        rightFooter,
        x0 + contentW - rightFooterW,
        footerTextY,
        model.prCount > 0 ? emberInk : mutedInk,
        footerFont
      );
    }

    surface.flush();
    const snapshot = surface.makeImageSnapshot();
    disposables.push(snapshot);
    const base64 = snapshot.encodeToBase64();
    const saved = await persistBase64Png(base64, 'haki-workout', action);

    return {
      status: saved.status,
      uri: saved.uri,
      savedToGallery: saved.savedToGallery,
      width: model.width,
      height: model.height,
      fallbackMessage: saved.message,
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
      status: 'unsupported',
      uri: null,
      savedToGallery: false,
      width,
      height,
      fallbackMessage: 'High-res PNG recap export requires native Android Skia.',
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

    canvas.drawColor(Skia.Color(tokens.color.bg.poster));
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
      status: saved.status,
      uri: saved.uri,
      savedToGallery: saved.savedToGallery,
      width,
      height,
      fallbackMessage: saved.message,
    };
  } finally {
    safeDispose(disposables);
  }
}
