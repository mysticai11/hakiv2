import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Canvas,
  Fill,
  FilterMode,
  Image as SkiaImage,
  Line,
  MipmapMode,
  Rect,
  RoundedRect,
  Text as SkiaText,
  useFont,
  useImage,
} from 'react-native-skia';
import frontDarkImg from '../../assets/anatomy/front_dark.png';
import frontLightImg from '../../assets/anatomy/front_light.png';
import jetBrainsMonoBold from '../../assets/fonts/JetBrainsMono-Bold.ttf';
import jetBrainsMonoMedium from '../../assets/fonts/JetBrainsMono-Medium.ttf';
import newsreaderMedium from '../../assets/fonts/Newsreader-Medium.ttf';
import plusJakartaSansRegular from '../../assets/fonts/PlusJakartaSans-Regular.ttf';
import plusJakartaSansSemiBold from '../../assets/fonts/PlusJakartaSans-SemiBold.ttf';
import sealPrDark from '../../assets/stamps/seal_pr_dark.png';
import sealPrLight from '../../assets/stamps/seal_pr_light.png';
import { getPlateHeightRatio } from '../../src/domain/plates';
import {
  wrapPosterTitleLines,
  type MonthlyRecapModel,
  type PosterAspect,
  type PosterFrameMode,
  type WeeklyRecapModel,
  type WorkoutPosterModel,
} from '../../src/domain/posters';
import { DARK_PALETTE, LIGHT_PALETTE, type ThemeMode } from '../../src/theme';

export interface SkiaSnapshotRef {
  readonly makeImageSnapshot?: () => {
    readonly encodeToBase64?: () => string;
  } | null;
}

export interface PosterSkiaOffscreenProps {
  readonly canvasRef: React.RefObject<SkiaSnapshotRef | null>;
  readonly scope: 'day' | 'week' | 'month';
  readonly aspect: PosterAspect;
  readonly frameMode: PosterFrameMode;
  readonly posterTheme: ThemeMode;
  readonly photoUri: string | null;
  readonly dayModel: WorkoutPosterModel | null;
  readonly weekModel: WeeklyRecapModel;
  readonly monthModel: MonthlyRecapModel;
}

/**
 * Complete High-DPI (`1080×1350` or `1080×1920`) offscreen Skia canvas compositor
 * (`AGENTS.md` §6). Renders only when `isSkiaGpuAvailable()` returns true so Android
 * PNG exports capture the full visual composition rather than a blank placeholder frame.
 */
export function PosterSkiaOffscreen({
  canvasRef,
  scope,
  aspect,
  frameMode,
  posterTheme,
  photoUri,
  dayModel,
  weekModel,
  monthModel,
}: PosterSkiaOffscreenProps): React.JSX.Element {
  const palette = posterTheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  const w = 1080;
  const h = aspect === '4:5' ? 1350 : 1920;
  const isFramed = frameMode === 'framed';
  const cardX = isFramed ? 48 : 0;
  const cardY = isFramed ? 48 : 0;
  const cardW = isFramed ? w - 96 : w;
  const cardH = isFramed ? h - 96 : h;
  const padX = cardX + 64;
  const contentW = cardW - 128;

  const displayFont = useFont(newsreaderMedium, aspect === '4:5' ? 58 : 62);
  const sansSemi = useFont(plusJakartaSansSemiBold, 30);
  const sansBody = useFont(plusJakartaSansRegular, 26);
  const monoMed = useFont(jetBrainsMonoMedium, 24);
  const monoStat = useFont(jetBrainsMonoBold, 38);

  const photoImage = useImage(photoUri);
  const anatomyImage = useImage(posterTheme === 'dark' ? frontDarkImg : frontLightImg);
  const sealImage = useImage(posterTheme === 'dark' ? sealPrDark : sealPrLight);

  const dateLine =
    scope === 'day'
      ? dayModel?.dateLabel ?? 'No session'
      : scope === 'week'
        ? weekModel.rangeLabel
        : monthModel.monthLabel;

  const headlineText =
    scope === 'day'
      ? dayModel?.title ?? 'HAKI Training Log'
      : scope === 'week'
        ? 'Weekly Recap'
        : monthModel.monthLabel;
  const titleLines = wrapPosterTitleLines(headlineText, 22, 2);

  const headerBottomY = cardY + 96;
  const titleStartY = headerBottomY + 84;
  const statsY = titleStartY + titleLines.length * 72 + 24;
  const statGap = 20;
  const statW = Math.floor((contentW - statGap * 2) / 3);
  const statH = 128;

  const statItems =
    scope === 'day'
      ? (dayModel?.stats ?? []).slice(0, 3)
      : scope === 'week'
        ? [
            { label: 'Sessions', value: String(weekModel.sessionCount) },
            { label: 'Working sets', value: String(weekModel.totalWorkingSets) },
            { label: 'Volume', value: weekModel.totalVolumeLabel },
          ]
        : [
            { label: 'Sessions', value: String(monthModel.sessionCount) },
            { label: 'Active days', value: String(monthModel.activeDays) },
            { label: 'Volume', value: monthModel.totalVolumeLabel },
          ];

  const mainSectionY = statsY + statH + 40;
  const footerY = cardY + cardH - 80;
  const anatomyW = 240;
  const anatomyH = Math.round(aspect === '4:5' ? 420 : 520);
  const anatomyX = cardX + cardW - anatomyW - 56;
  const anatomyY = footerY - anatomyH - 28;
  const plateStrip = scope === 'day' ? dayModel?.heaviestBarbellLift?.plateSolution.displaySleeveDisks ?? [] : [];

  return (
    <View style={styles.offscreenCanvas} pointerEvents="none">
      <Canvas ref={canvasRef as never} style={{ width: w, height: h }}>
        <Fill color={palette.ground} />
        <RoundedRect
          x={cardX}
          y={cardY}
          width={cardW}
          height={cardH}
          r={isFramed ? 36 : 0}
          color={palette.surface}
        />

        {photoImage ? (
          <>
            <SkiaImage
              image={photoImage}
              x={cardX}
              y={cardY}
              width={cardW}
              height={cardH}
              fit="cover"
            />
            <RoundedRect
              x={cardX}
              y={cardY}
              width={cardW}
              height={cardH}
              r={isFramed ? 36 : 0}
              color={palette.scrim}
            />
          </>
        ) : null}

        {/* Frame border */}
        {isFramed ? (
          <RoundedRect
            x={cardX}
            y={cardY}
            width={cardW}
            height={cardH}
            r={36}
            color={palette.hairlineStrong}
            style="stroke"
            strokeWidth={3}
          />
        ) : null}

        {/* Masthead */}
        {monoMed ? (
          <SkiaText
            x={padX}
            y={headerBottomY - 12}
            text="HAKI  /  TRAINING LOG"
            font={monoMed}
            color={palette.inkSecondary}
          />
        ) : null}
        {monoMed ? (
          <SkiaText
            x={cardX + cardW - 64 - Math.min(340, dateLine.length * 14)}
            y={headerBottomY - 12}
            text={dateLine}
            font={monoMed}
            color={palette.inkTertiary}
          />
        ) : null}
        <Line
          p1={{ x: padX, y: headerBottomY + 12 }}
          p2={{ x: cardX + cardW - 64, y: headerBottomY + 12 }}
          color={palette.hairline}
          strokeWidth={2}
        />

        {/* Editorial Headline */}
        {displayFont
          ? titleLines.map((line, idx) => (
              <SkiaText
                key={`title-${idx}`}
                x={padX}
                y={titleStartY + idx * 72}
                text={line}
                font={displayFont}
                color={palette.inkPrimary}
              />
            ))
          : null}

        {/* 3 Primary Telemetry Tiles */}
        {statItems.map((st, idx) => {
          const sx = padX + idx * (statW + statGap);
          return (
            <React.Fragment key={`stat-${idx}`}>
              <RoundedRect
                x={sx}
                y={statsY}
                width={statW}
                height={statH}
                r={20}
                color={palette.well}
              />
              <RoundedRect
                x={sx}
                y={statsY}
                width={statW}
                height={statH}
                r={20}
                color={palette.wellBorder}
                style="stroke"
                strokeWidth={2}
              />
              {monoMed ? (
                <SkiaText
                  x={sx + 24}
                  y={statsY + 46}
                  text={st.label.toUpperCase()}
                  font={monoMed}
                  color={palette.inkTertiary}
                />
              ) : null}
              {monoStat ? (
                <SkiaText
                  x={sx + 24}
                  y={statsY + 98}
                  text={st.value}
                  font={monoStat}
                  color={palette.inkPrimary}
                />
              ) : null}
            </React.Fragment>
          );
        })}

        {/* Scope-Specific High-DPI Body */}
        {scope === 'day' && dayModel ? (
          <>
            {plateStrip.length > 0 ? (
              <>
                <RoundedRect
                  x={padX}
                  y={mainSectionY}
                  width={contentW}
                  height={92}
                  r={18}
                  color={palette.well}
                />
                {monoMed ? (
                  <SkiaText
                    x={padX + 24}
                    y={mainSectionY + 54}
                    text={`TOP BARBELL  ${dayModel.heaviestBarbellLift?.topSetLabel ?? ''}`}
                    font={monoMed}
                    color={palette.inkSecondary}
                  />
                ) : null}
                {/* Right-aligned plate slice silhouette */}
                <Rect
                  x={cardX + cardW - 320}
                  y={mainSectionY + 42}
                  width={220}
                  height={8}
                  color={palette.inkTertiary}
                />
                {plateStrip.slice(0, 5).map((disk, dIdx) => {
                  const ratio = getPlateHeightRatio(
                    disk.weight,
                    dayModel.heaviestBarbellLift?.plateSolution.unit ?? 'kg'
                  );
                  const diskH = Math.max(24, Math.min(64, Math.round(ratio * 64)));
                  return (
                    <RoundedRect
                      key={`disk-${dIdx}`}
                      x={cardX + cardW - 300 + dIdx * 24}
                      y={mainSectionY + 46 - Math.round(diskH / 2)}
                      width={16}
                      height={diskH}
                      r={4}
                      color={palette.accent}
                    />
                  );
                })}
              </>
            ) : null}

            {/* Up to 7 visible session exercises cleanly placed left of the carved figure */}
            {dayModel.rows.slice(0, 7).map((row, idx) => {
              const rowY =
                mainSectionY + (plateStrip.length > 0 ? 132 : 24) + idx * 72;
              const leftMaxW = contentW - anatomyW - 28;
              return (
                <React.Fragment key={row.id}>
                  {sansSemi ? (
                    <SkiaText
                      x={padX}
                      y={rowY}
                      text={
                        row.name.length > 24
                          ? `${row.name.slice(0, 23)}…`
                          : row.name
                      }
                      font={sansSemi}
                      color={palette.inkPrimary}
                    />
                  ) : null}
                  {monoMed ? (
                    <SkiaText
                      x={padX}
                      y={rowY + 32}
                      text={
                        row.hasPR
                          ? `${row.topSetLabel}  /  ${row.workingSetsCount} sets  PR`
                          : `${row.topSetLabel}  /  ${row.workingSetsCount} sets`
                      }
                      font={monoMed}
                      color={row.hasPR ? palette.sage : palette.inkSecondary}
                    />
                  ) : null}
                  <Line
                    p1={{ x: padX, y: rowY + 46 }}
                    p2={{ x: padX + leftMaxW, y: rowY + 46 }}
                    color={palette.hairline}
                    strokeWidth={1.5}
                  />
                </React.Fragment>
              );
            })}
            {dayModel.overflowLabel && sansBody ? (
              <SkiaText
                x={padX}
                y={mainSectionY + (plateStrip.length > 0 ? 132 : 24) + Math.min(7, dayModel.rows.length) * 72 + 12}
                text={dayModel.overflowLabel}
                font={sansBody}
                color={palette.inkTertiary}
              />
            ) : null}
          </>
        ) : null}

        {scope === 'week' ? (
          <>
            {weekModel.dayBars.map((bar, idx) => {
              const barAreaW = contentW - anatomyW - 36;
              const colW = Math.floor(barAreaW / 7) - 10;
              const bx = padX + idx * (colW + 10);
              const trackH = 340;
              const fillH = bar.isActive ? Math.max(24, Math.round(bar.barRatio * trackH)) : 0;
              return (
                <React.Fragment key={bar.dateKey}>
                  <RoundedRect
                    x={bx}
                    y={mainSectionY}
                    width={colW}
                    height={trackH}
                    r={12}
                    color={palette.well}
                  />
                  {fillH > 0 ? (
                    <RoundedRect
                      x={bx}
                      y={mainSectionY + (trackH - fillH)}
                      width={colW}
                      height={fillH}
                      r={12}
                      color={palette.accent}
                    />
                  ) : null}
                  {monoMed ? (
                    <SkiaText
                      x={bx + 8}
                      y={mainSectionY + trackH + 38}
                      text={bar.weekdayShort.slice(0, 2)}
                      font={monoMed}
                      color={bar.isActive ? palette.inkPrimary : palette.inkTertiary}
                    />
                  ) : null}
                </React.Fragment>
              );
            })}
          </>
        ) : null}

        {scope === 'month' ? (
          <>
            {monthModel.gridCells.slice(0, 4).map((cell, idx) => {
              const leftAreaW = contentW - anatomyW - 36;
              const cellW = Math.floor((leftAreaW - 18) / 2);
              const cellH = 160;
              const col = idx % 2;
              const row = Math.floor(idx / 2);
              const cx = padX + col * (cellW + 18);
              const cy = mainSectionY + row * (cellH + 18);
              return (
                <React.Fragment key={cell.label}>
                  <RoundedRect
                    x={cx}
                    y={cy}
                    width={cellW}
                    height={cellH}
                    r={18}
                    color={palette.well}
                  />
                  {monoMed ? (
                    <SkiaText
                      x={cx + 20}
                      y={cy + 52}
                      text={cell.label.toUpperCase()}
                      font={monoMed}
                      color={palette.inkTertiary}
                    />
                  ) : null}
                  {monoStat ? (
                    <SkiaText
                      x={cx + 20}
                      y={cy + 114}
                      text={cell.value}
                      font={monoStat}
                      color={palette.inkPrimary}
                    />
                  ) : null}
                </React.Fragment>
              );
            })}
          </>
        ) : null}

        {/* Intact Carved Anatomy Figure (Never feet-clipped) */}
        {anatomyImage ? (
          <SkiaImage
            image={anatomyImage}
            x={anatomyX}
            y={anatomyY}
            width={anatomyW}
            height={anatomyH}
            fit="contain"
          />
        ) : null}

        {/* Nearest-Neighbor 4x Archival Seal + Footer */}
        <Line
          p1={{ x: padX, y: footerY - 36 }}
          p2={{ x: cardX + cardW - 64, y: footerY - 36 }}
          color={palette.hairline}
          strokeWidth={2}
        />
        {sealImage ? (
          <SkiaImage
            image={sealImage}
            x={padX}
            y={footerY - 12}
            width={48}
            height={48}
            fit="contain"
            sampling={{ filter: FilterMode.Nearest, mipmap: MipmapMode.None }}
          />
        ) : null}
        {monoMed ? (
          <SkiaText
            x={padX + 68}
            y={footerY + 20}
            text={
              scope === 'day'
                ? `${dayModel?.prCount ?? 0} PRs  /  OFFLINE VAULT`
                : scope === 'week'
                  ? `${weekModel.activeDays} ACTIVE DAYS  /  ${weekModel.totalPRs} PRs`
                  : `${monthModel.totalDurationLabel}  /  ${monthModel.totalPRs} PRs`
            }
            font={monoMed}
            color={palette.inkSecondary}
          />
        ) : null}
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  offscreenCanvas: {
    position: 'absolute',
    start: -9999,
    top: -9999,
    opacity: 0,
  },
});
