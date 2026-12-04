/**
 * HAKI Workout Poster Studio (v4 — Editorial Sports Print Edition)
 * Generates gallery-grade 1080px social posters across three modes:
 *   - 'editorial': Tactile film-grain Swiss sports poster (4:5 Post & 9:16 Story)
 *   - 'photo':     Gym cover photo backdrop with frosted glass telemetry dock
 *   - 'sticker':   Alpha-transparent PNG HUD overlay engineered for Stories & Reels
 */

import { computeE1RM, getSetTonnageKg, getWorkoutMuscles, hasCompletedSets } from './analytics.js';
import { MUSCLE_META, getExerciseById } from './exercises.js';
import {
  formatDuration,
  formatTonnageDisplay,
  formatWeightNumber,
  isExerciseBodyweight,
} from './formatters.js';
import {
  ANATOMY_VIEWBOX,
  FRONT_BODY_SHELL,
  BACK_BODY_SHELL,
  FRONT_DETAIL_PATHS,
  BACK_DETAIL_PATHS,
  FRONT_MUSCLE_PATHS,
  BACK_MUSCLE_PATHS,
} from './anatomyPaths.js';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_FEED_HEIGHT = 1350;
export const SHARE_STORY_HEIGHT = 1920;

const RED_RAMP = ['#4A0E0E', '#991B1B', '#DC2626', '#FF4D4D'];

function redStopForActivation(act) {
  if (!act) return null;
  if (act.level !== 'primary') return RED_RAMP[0];
  const r = Number(act.intensity) || 0;
  if (r >= 0.78) return RED_RAMP[3];
  if (r >= 0.45) return RED_RAMP[2];
  if (r >= 0.20) return RED_RAMP[1];
  return RED_RAMP[0];
}

function drawIntensityLegend(ctx, centerX, y, inkMuted) {
  ctx.save();
  const sw = 18;
  const sh = 6;
  const gap = 5;
  const swatchesW = RED_RAMP.length * sw + (RED_RAMP.length - 1) * gap;
  ctx.font = '600 12px "JetBrains Mono", monospace';
  const lowW = ctx.measureText('LOW').width;
  const highW = ctx.measureText('HIGH').width;
  const totalW = lowW + 10 + swatchesW + 10 + highW;
  let sx = centerX - totalW / 2;

  ctx.fillStyle = inkMuted;
  ctx.textAlign = 'left';
  ctx.fillText('LOW', sx, y + 4);
  sx += lowW + 10;

  for (const col of RED_RAMP) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(sx, y - 3, sw, sh, 3);
    ctx.fill();
    sx += sw + gap;
  }

  ctx.fillStyle = inkMuted;
  ctx.fillText('HIGH', sx + 5, y + 4);
  ctx.restore();
}

let cachedGrainCanvas = null;

function getGrainPattern(ctx, isLight) {
  if (typeof document === 'undefined') return null;
  if (!cachedGrainCanvas) {
    const gc = document.createElement('canvas');
    gc.width = 128;
    gc.height = 128;
    const gctx = gc.getContext('2d');
    if (gctx) {
      const img = gctx.createImageData(128, 128);
      const d = img.data;
      // Deterministic lightweight LCG grain — crisp zero-blur print tooth
      let seed = 133791;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const v = (seed >>> 24) & 255;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      gctx.putImageData(img, 0, 0);
    }
    cachedGrainCanvas = gc;
  }
  try {
    const pat = ctx.createPattern(cachedGrainCanvas, 'repeat');
    if (!pat) return null;
    ctx.save();
    ctx.globalAlpha = isLight ? 0.028 : 0.036;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    return pat;
  } catch {
    return null;
  }
}

function setLetterSpacing(ctx, value = '0px') {
  try {
    if ('letterSpacing' in ctx) ctx.letterSpacing = value;
  } catch { }
}

function formatPosterDate(session) {
  const raw = session?.dateKey;
  const d = raw ? new Date(`${raw}T12:00:00`) : new Date();
  if (Number.isNaN(d.getTime())) return 'Recent session';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatPosterTitle(session, rankedMuscles = []) {
  let rawName = String(session?.name || '').trim();
  if (!rawName || (/^freestyle session$/i.test(rawName) && rankedMuscles?.length > 0)) {
    const primaryLabel = rankedMuscles?.[0]?.label;
    rawName = primaryLabel ? `${primaryLabel} Session` : (rawName || 'Workout');
  }
  if (session?.programWeek != null && Number.isFinite(Number(session.programWeek)) && !rawName.toLowerCase().includes('week')) {
    return `${rawName} · Week ${Number(session.programWeek)}`;
  }
  return rawName;
}

function clipSingleLine(ctx, text, maxWidth) {
  const full = String(text || '').trim().replace(/\s+/g, ' ');
  if (!full) return { text: 'Workout', clipped: false };
  if (ctx.measureText(full).width <= maxWidth) return { text: full, clipped: false };
  let out = full;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1).trim();
  }
  return { text: out ? `${out}…` : '…', clipped: true };
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return ['Workout'];
  if (maxLines <= 1) return [clipSingleLine(ctx, clean, maxWidth).text];

  const words = clean.split(' ');
  const lines = [];
  let cur = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else if (lines.length < maxLines - 1) {
      lines.push(cur);
      cur = words[i];
    } else {
      const rest = `${cur} ${words.slice(i).join(' ')}`;
      lines.push(clipSingleLine(ctx, rest, maxWidth).text);
      return lines;
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}

function fitLines(ctx, text, maxWidth, startPx, minPx, maxLines = 2, weight = '600', family = '"Instrument Sans", sans-serif') {
  const clean = String(text || '').trim().replace(/\s+/g, ' ') || 'Workout';
  let px = startPx;
  while (px >= minPx) {
    ctx.font = `${weight} ${px}px ${family}`;
    const lines = wrapTextLines(ctx, clean, maxWidth, maxLines);
    const joined = lines.join(' ');
    const overflowedSingle = lines.length === 1 && ctx.measureText(lines[0]).width > maxWidth;
    if (!joined.includes('…') && !overflowedSingle) {
      return { px, lines };
    }
    px -= 2;
  }
  ctx.font = `${weight} ${minPx}px ${family}`;
  return { px: minPx, lines: wrapTextLines(ctx, clean, maxWidth, maxLines) };
}

function fitFontSize(ctx, text, maxWidth, startPx, minPx, weight = '800', family = '"Instrument Sans", sans-serif') {
  let px = startPx;
  while (px > minPx) {
    ctx.font = `${weight} ${px}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return px;
    px -= 4;
  }
  return minPx;
}

/**
 * Derive trained muscle activation from completed working sets (warm-ups excluded).
 * Ranked strictly by primary working sets first so workout focus matches headline split.
 */
function collectSessionMuscles(session, customExercises) {
  const map = new Map();
  const ensure = (id) => {
    if (!id || id === 'other') return null;
    if (!map.has(id)) {
      map.set(id, {
        id,
        label: (MUSCLE_META[id] || {}).label || id,
        primarySets: 0,
        assistScore: 0,
        isPrimary: false,
      });
    }
    return map.get(id);
  };

  const exercises = session?.exercises || [];
  const hasAnyCompleted = exercises.some(ex =>
    (ex.sets || []).some(s => s.isCompleted !== false && s.setType !== 'warmup')
  );

  for (const ex of exercises) {
    const catEx = getExerciseById(ex.exerciseId || ex.id, customExercises);
    const primary = ex.primaryMuscle || catEx?.primaryMuscle;
    const secondary = ex.secondaryMuscle || catEx?.secondaryMuscle;

    const workingCount = (ex.sets || []).filter(
      s => s.isCompleted !== false && s.setType !== 'warmup'
    ).length;
    const effectiveCount = hasAnyCompleted ? workingCount : Math.max(1, (ex.sets || []).length);
    if (effectiveCount <= 0) continue;

    const pEntry = ensure(primary);
    if (pEntry) {
      pEntry.primarySets += effectiveCount;
      pEntry.isPrimary = true;
    }

    const sEntry = ensure(secondary);
    if (sEntry) {
      sEntry.assistScore += effectiveCount * 0.5;
    }
  }

  let maxScore = 1;
  for (const entry of map.values()) {
    const total = entry.primarySets + entry.assistScore;
    if (total > maxScore) maxScore = total;
  }

  const ranked = Array.from(map.values())
    .map(entry => {
      const total = entry.primarySets + entry.assistScore;
      return {
        id: entry.id,
        label: entry.label,
        level: entry.isPrimary ? 'primary' : 'secondary',
        sets: entry.primarySets,
        score: total,
        intensity: Math.max(0.35, Math.min(1, total / maxScore)),
      };
    })
    .sort((a, b) => {
      if (a.level !== b.level) return a.level === 'primary' ? -1 : 1;
      if (b.sets !== a.sets) return b.sets - a.sets;
      return b.score - a.score;
    });

  return {
    activationMap: new Map(ranked.map(m => [m.id, m])),
    rankedMuscles: ranked,
  };
}

function extractPosterData(session, unit, customExercises) {
  let prCount = 0;
  let workingSets = 0;
  let volumeKg = 0;
  let peakLift = null;

  const validExercises = [];

  for (const ex of session?.exercises || []) {
    const wSets = (ex.sets || []).filter(s => s.isCompleted !== false && s.setType !== 'warmup');
    if (wSets.length === 0) continue;

    const catEx = getExerciseById(ex.exerciseId || ex.id, customExercises);
    const isBW = isExerciseBodyweight(ex, catEx);
    let bestSet = null;
    let bestScore = -1;
    let exPR = false;

    for (const s of wSets) {
      workingSets++;
      volumeKg += getSetTonnageKg(s);
      if (s.isPR) {
        prCount++;
        exPR = true;
      }
      const w = Number(s.weightKg) || 0;
      const r = Number(s.reps) || 0;
      const score = w * r + r * 0.1 + (s.isPR ? 10000 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestSet = s;
      }
    }

    const bestW = Number(bestSet?.weightKg) || 0;
    const bestR = Number(bestSet?.reps) || 0;
    const e1rm = bestW > 0 ? computeE1RM(bestW, bestR) : 0;
    const loadNum = formatWeightNumber(bestW, unit);
    const setSummary = isBW || bestW <= 0
      ? (bestW > 0 ? `BW+${loadNum} ${unit} × ${bestR}` : `BW × ${bestR}`)
      : `${loadNum} ${unit} × ${bestR}`;

    const item = {
      name: ex.name || 'Exercise',
      setsCount: wSets.length,
      bestSet,
      isBW,
      e1rm,
      isPR: exPR,
      setSummary,
    };
    validExercises.push(item);

    const peakScore = (exPR ? 100000 : 0) + (e1rm > 0 ? e1rm : bestR);
    if (!peakLift || peakScore > peakLift.peakScore) {
      peakLift = { ...item, peakScore };
    }
  }

  if (session?.hasPR && prCount === 0) prCount = 1;

  const highlights = [...validExercises]
    .sort((a, b) => (b.isPR ? 1 : 0) - (a.isPR ? 1 : 0))
    .slice(0, 5);

  const duration = Number(session?.durationMinutes) || 45;
  const tonnageDisp = formatTonnageDisplay(volumeKg, unit);
  const { activationMap, rankedMuscles } = collectSessionMuscles(session, customExercises);
  const consistentMuscles = getWorkoutMuscles(session, customExercises, { limit: 3 });

  return {
    prCount,
    workingSets,
    volumeKg,
    tonnageCompact: volumeKg > 0 ? tonnageDisp.compact : `${workingSets} ${workingSets === 1 ? 'set' : 'sets'}`,
    durationText: formatDuration(duration),
    durationMinutes: duration,
    exerciseCount: validExercises.length,
    validExercises,
    highlights,
    peakLift,
    activationMap,
    rankedMuscles,
    musclesLine: consistentMuscles.map(m => m.label).join(' · '),
  };
}

/**
 * Dimensional architectural body sculpture with seamless resting silhouette
 * and lit volumetric primary muscle gradients (never segmented clip-art boxes).
 */
function drawSculptedAnatomy(ctx, {
  x,
  y,
  scale,
  shellPaths = [],
  structurePaths = [],
  detailPaths = [],
  musclePaths,
  activationMap,
  isLight = false,
  transparentMode = false,
  whiteInk = true,
  showAxis = false,
}) {
  if (typeof Path2D === 'undefined') return;

  const figW = ANATOMY_VIEWBOX.w * scale;
  const figH = ANATOMY_VIEWBOX.h * scale;
  const bodyOutlines = shellPaths.length > 0 ? shellPaths : structurePaths;

  if (showAxis) {
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(9, 9, 11, 0.075)' : 'rgba(255, 255, 255, 0.065)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x + figW / 2, y - 4);
    ctx.lineTo(x + figW / 2, y + figH + 4);
    ctx.stroke();

    [y + 56 * scale, y + 148 * scale].forEach(ty => {
      ctx.beginPath();
      ctx.moveTo(x + 12 * scale, ty);
      ctx.lineTo(x + 22 * scale, ty);
      ctx.moveTo(x + figW - 22 * scale, ty);
      ctx.lineTo(x + figW - 12 * scale, ty);
      ctx.stroke();
    });
    ctx.restore();
  }

  const baseFill = transparentMode
    ? (whiteInk ? 'rgba(255, 255, 255, 0.14)' : 'rgba(9, 9, 11, 0.14)')
    : (isLight ? '#E2DED5' : '#191B23');
  const baseStroke = transparentMode
    ? (whiteInk ? 'rgba(255, 255, 255, 0.18)' : 'rgba(9, 9, 11, 0.18)')
    : (isLight ? 'rgba(9, 9, 11, 0.10)' : 'rgba(255, 255, 255, 0.08)');

  const assistStroke = isLight && !transparentMode
    ? 'rgba(127, 29, 29, 0.45)'
    : 'rgba(185, 28, 28, 0.42)';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Subtle top-lit sculptural base gradient on unified silhouette
  const shellGrad = ctx.createLinearGradient(0, 8, 0, ANATOMY_VIEWBOX.h);
  if (transparentMode) {
    const tCol = whiteInk ? 'rgba(255, 255, 255, 0.09)' : 'rgba(9, 9, 11, 0.10)';
    shellGrad.addColorStop(0, tCol);
    shellGrad.addColorStop(1, tCol);
  } else if (isLight) {
    shellGrad.addColorStop(0, '#F0EDE6');
    shellGrad.addColorStop(0.55, '#E7E3DA');
    shellGrad.addColorStop(1, '#DCD7CC');
  } else {
    shellGrad.addColorStop(0, '#1B1D26');
    shellGrad.addColorStop(0.45, '#13141B');
    shellGrad.addColorStop(1, '#0E0F15');
  }

  for (const d of bodyOutlines) {
    const p = new Path2D(d);
    ctx.fillStyle = shellGrad;
    ctx.strokeStyle = transparentMode ? baseStroke : (isLight ? 'rgba(9, 9, 11, 0.14)' : 'rgba(255, 255, 255, 0.11)');
    ctx.lineWidth = 1.0 / scale;
    ctx.lineJoin = 'round';
    ctx.fill(p);
    ctx.stroke(p);
  }

  // Inactive & assist muscle regions layered inside body silhouette
  for (const part of musclePaths) {
    const act = activationMap.get(part.id);
    if (act && act.level === 'primary') continue;
    const p = new Path2D(part.d);
    if (!act) {
      ctx.fillStyle = baseFill;
      ctx.strokeStyle = baseStroke;
      ctx.lineWidth = 0.65 / scale;
      ctx.lineJoin = 'round';
      ctx.fill(p);
      ctx.stroke(p);
    } else {
      ctx.save();
      ctx.globalAlpha = 0.56;
      ctx.fillStyle = RED_RAMP[0];
      ctx.fill(p);
      ctx.restore();
      ctx.strokeStyle = assistStroke;
      ctx.lineWidth = 0.85 / scale;
      ctx.lineJoin = 'round';
      ctx.stroke(p);
    }
  }

  // 4-stop single-hue red ramp for primary active muscles
  for (const part of musclePaths) {
    const act = activationMap.get(part.id);
    if (!act || act.level !== 'primary') continue;
    const p = new Path2D(part.d);

    ctx.fillStyle = redStopForActivation(act) || RED_RAMP[2];
    ctx.fill(p);

    ctx.strokeStyle = isLight && !transparentMode
      ? 'rgba(255, 255, 255, 0.28)'
      : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 0.85 / scale;
    ctx.lineJoin = 'round';
    ctx.stroke(p);
  }

  // Faint anatomical contour landmarks (clavicles, patella, spinal groove)
  if (detailPaths.length > 0) {
    ctx.strokeStyle = transparentMode
      ? (whiteInk ? 'rgba(255,255,255,0.20)' : 'rgba(9,9,11,0.18)')
      : (isLight ? 'rgba(9,9,11,0.13)' : 'rgba(255,255,255,0.11)');
    ctx.lineWidth = 0.65 / scale;
    ctx.lineCap = 'round';
    for (const d of detailPaths) {
      ctx.stroke(new Path2D(d));
    }
  }

  ctx.restore();
}

function drawCoverImage(ctx, img, dx, dy, dw, dh, focusY = 0.38) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const imgRatio = iw / ih;
  const boxRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (imgRatio > boxRatio) {
    sw = ih * boxRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / boxRatio;
    sy = (ih - sh) * Math.max(0, Math.min(1, focusY));
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

async function loadImageSafe(src) {
  if (!src || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = src;
  });
}

function drawBrandMark(ctx, x, y, inkPrimary, coral) {
  ctx.save();
  // 5-bar HAKI barbell-H geometric mark mapped to 28x24px
  const s = 28 / 64;
  const oy = y + 3;

  ctx.save();
  ctx.globalAlpha = 0.56;
  ctx.fillStyle = inkPrimary;
  ctx.beginPath();
  ctx.roundRect(x + 5 * s, oy + 19 * s, 5 * s, 26 * s, 1);
  ctx.roundRect(x + 54 * s, oy + 19 * s, 5 * s, 26 * s, 1);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = inkPrimary;
  ctx.beginPath();
  ctx.roundRect(x + 13 * s, oy + 10 * s, 10 * s, 44 * s, 1.5);
  ctx.roundRect(x + 41 * s, oy + 10 * s, 10 * s, 44 * s, 1.5);
  ctx.fill();

  ctx.fillStyle = coral;
  ctx.beginPath();
  ctx.roundRect(x + 25 * s, oy + 28 * s, 14 * s, 8 * s, 1.5);
  ctx.fill();

  setLetterSpacing(ctx, '0.06em');
  ctx.fillStyle = inkPrimary;
  ctx.font = '600 28px "Instrument Sans", sans-serif';
  ctx.fillText('HAKI', x + 39, y + 26);
  setLetterSpacing(ctx, '0px');
  ctx.restore();
}

function drawKeyLiftsRows(ctx, { x, y, width, highlights, rowStep, inkPrimary, inkMuted, hairline, amber, namePx = 22, valPx = 19, showDivider = true }) {
  const baseOffset = Math.round(rowStep * 0.62);
  highlights.forEach((item, idx) => {
    const ry = y + idx * rowStep;

    const setsText = `${item.setsCount}s · `;
    const valText = item.setSummary;
    const prGap = item.isPR ? Math.round(valPx * 2.15) : 0;

    ctx.font = `700 ${valPx}px "JetBrains Mono", monospace`;
    const valW = ctx.measureText(valText).width;
    ctx.font = `500 ${Math.max(13, valPx - 3)}px "JetBrains Mono", monospace`;
    const setsW = ctx.measureText(setsText).width;

    const totalRightW = setsW + valW + prGap;
    const nameAvailW = Math.max(110, width - totalRightW - 18);

    const fitted = fitLines(ctx, item.name, nameAvailW, namePx, Math.max(12, namePx - 6), 1, '600', '"Instrument Sans", sans-serif');
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 ${fitted.px}px "Instrument Sans", sans-serif`;
    ctx.fillText(fitted.lines[0], x, ry + baseOffset);

    const valRightX = x + width - prGap;
    ctx.textAlign = 'right';
    ctx.fillStyle = inkPrimary;
    ctx.font = `700 ${valPx}px "JetBrains Mono", monospace`;
    ctx.fillText(valText, valRightX, ry + baseOffset);

    ctx.fillStyle = inkMuted;
    ctx.font = `500 ${Math.max(13, valPx - 3)}px "JetBrains Mono", monospace`;
    ctx.fillText(setsText, valRightX - valW - 2, ry + baseOffset);

    if (item.isPR) {
      ctx.fillStyle = amber;
      ctx.font = `700 ${Math.max(12, valPx - 4)}px "JetBrains Mono", monospace`;
      ctx.fillText('PR', x + width, ry + baseOffset);
    }
    ctx.textAlign = 'left';

    if (showDivider && idx < highlights.length - 1) {
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, ry + rowStep - 2);
      ctx.lineTo(x + width, ry + rowStep - 2);
      ctx.stroke();
    }
  });
}

function drawFullSessionLedger(ctx, { x, y, width, maxHeight, lifts = [], inkPrimary, inkMuted, hairline, amber, preferredStep = 52 }) {
  if (!lifts || lifts.length === 0) return 0;

  const useTwoCol = maxHeight < lifts.length * 38 && width >= 720 && lifts.length > 3;
  if (!useTwoCol) {
    const step = Math.min(preferredStep, Math.max(30, Math.floor(maxHeight / lifts.length)));
    const compact = step < 42;
    drawKeyLiftsRows(ctx, {
      x,
      y,
      width,
      highlights: lifts,
      rowStep: step,
      inkPrimary,
      inkMuted,
      hairline,
      amber,
      namePx: compact ? 19 : 22,
      valPx: compact ? 17 : 19,
    });
    return lifts.length * step;
  }

  const gutter = 38;
  const colW = (width - gutter) / 2;
  const perCol = Math.ceil(lifts.length / 2);
  const leftLifts = lifts.slice(0, perCol);
  const rightLifts = lifts.slice(perCol);
  const step = Math.min(48, Math.max(30, Math.floor(maxHeight / perCol)));
  const compact = step < 40;

  drawKeyLiftsRows(ctx, {
    x,
    y,
    width: colW,
    highlights: leftLifts,
    rowStep: step,
    inkPrimary,
    inkMuted,
    hairline,
    amber,
    namePx: compact ? 17 : 19,
    valPx: compact ? 15 : 17,
  });

  if (rightLifts.length > 0) {
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + colW + gutter / 2, y + 8);
    ctx.lineTo(x + colW + gutter / 2, y + perCol * step - 6);
    ctx.stroke();

    drawKeyLiftsRows(ctx, {
      x: x + colW + gutter,
      y,
      width: colW,
      highlights: rightLifts,
      rowStep: step,
      inkPrimary,
      inkMuted,
      hairline,
      amber,
      namePx: compact ? 17 : 19,
      valPx: compact ? 15 : 17,
    });
  }

  return perCol * step;
}

function renderEditorialPoster(ctx, W, H, data, session, options, palette) {
  const { inkPrimary, inkSecondary, inkMuted, hairline, coral, amber, isLight } = palette;
  const isStory = options.format === 'story';
  const margin = 72;
  const contentW = W - margin * 2;
  const unit = String(options.unit || 'kg').toLowerCase() === 'lb' ? 'lb' : 'kg';

  // Solid architectural HAKI canvas with subtle grain tooth
  ctx.fillStyle = isLight ? '#F6F8FA' : '#0D0E11';
  ctx.fillRect(0, 0, W, H);
  getGrainPattern(ctx, isLight);

  let y = isStory ? 128 : 70;

  // Top Masthead: HAKI mark + Date
  drawBrandMark(ctx, margin, y, inkPrimary, coral);
  ctx.fillStyle = inkSecondary;
  ctx.font = '500 18px "Instrument Sans", sans-serif';
  ctx.fillText(formatPosterDate(session), margin + 118, y + 25);

  y += isStory ? 88 : 74;

  // Minimal PR Ribbon
  if (data.prCount > 0) {
    const label = data.prCount === 1 ? 'NEW PERSONAL RECORD' : `${data.prCount} PERSONAL RECORDS`;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    setLetterSpacing(ctx, '1px');
    const tw = ctx.measureText(label).width;
    ctx.strokeStyle = isLight ? 'rgba(196, 46, 16, 0.45)' : 'rgba(255, 85, 51, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(margin, y, tw + 34, 30, 6);
    ctx.stroke();

    ctx.fillStyle = coral;
    ctx.beginPath();
    ctx.roundRect(margin + 12, y + 7, 3, 16, 1.5);
    ctx.fill();
    ctx.fillText(label, margin + 24, y + 20);
    setLetterSpacing(ctx, '0px');
    y += isStory ? 48 : 42;
  }

  // Hero Workout Title (clean Medium weight)
  ctx.fillStyle = inkPrimary;
  setLetterSpacing(ctx, '-2px');
  const titleFit = fitLines(ctx, formatPosterTitle(session, data.rankedMuscles), contentW, isStory ? 70 : 60, isStory ? 44 : 40, 2, '600', '"Instrument Sans", sans-serif');
  const lineH = Math.round(titleFit.px * 1.16);
  ctx.font = `600 ${titleFit.px}px "Instrument Sans", sans-serif`;
  titleFit.lines.forEach((line) => {
    ctx.fillText(line, margin, y + Math.round(titleFit.px * 0.82));
    y += lineH;
  });
  setLetterSpacing(ctx, '0px');

  y += isStory ? 18 : 14;
  const topMuscles = data.rankedMuscles.slice(0, 3).map(m => m.label);
  ctx.fillStyle = inkSecondary;
  ctx.font = '500 20px "Instrument Sans", sans-serif';
  ctx.fillText(
    topMuscles.length > 0 ? topMuscles.join(' · ') : 'Strength training',
    margin,
    y + 18
  );
  y += isStory ? 48 : 42;

  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(W - margin, y);
  ctx.stroke();

  if (isStory) {
    // 9:16 STORY EDITORIAL LAYOUT
    y += 46;

    // Monumental Volume left | Clean Vertical Stats right
    ctx.fillStyle = inkMuted;
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText(data.volumeKg > 0 ? 'TOTAL VOLUME' : 'COMPLETED SETS', margin, y + 14);

    setLetterSpacing(ctx, '-3.5px');
    const storyHeroPx = fitFontSize(ctx, data.tonnageCompact, 580, 114, 56);
    ctx.fillStyle = inkPrimary;
    ctx.font = `800 ${storyHeroPx}px "Instrument Sans", sans-serif`;
    ctx.fillText(data.tonnageCompact, margin, y + 124);
    setLetterSpacing(ctx, '0px');

    const metaRightX = margin + contentW;
    ctx.textAlign = 'right';
    ctx.fillStyle = inkMuted;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('DURATION', metaRightX, y + 14);
    ctx.fillStyle = inkPrimary;
    ctx.font = '700 34px "JetBrains Mono", monospace';
    ctx.fillText(data.durationText, metaRightX, y + 54);

    ctx.fillStyle = inkMuted;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('SETS', metaRightX, y + 102);
    ctx.fillStyle = inkPrimary;
    ctx.font = '700 34px "JetBrains Mono", monospace';
    ctx.fillText(String(data.workingSets), metaRightX, y + 142);
    ctx.textAlign = 'left';

    y += 172;
    ctx.strokeStyle = hairline;
    ctx.beginPath();
    ctx.moveTo(margin, y);
    ctx.lineTo(W - margin, y);
    ctx.stroke();

    // Enlarged Sculptural Anatomical Showcase + 4-stop Red Intensity Ramp
    y += 32;
    const figScale = 1.44;
    const figW = ANATOMY_VIEWBOX.w * figScale;
    const figH = ANATOMY_VIEWBOX.h * figScale;
    const frontX = margin;
    const backX = frontX + figW + 18;

    drawSculptedAnatomy(ctx, {
      x: frontX,
      y,
      scale: figScale,
      shellPaths: FRONT_BODY_SHELL,
      detailPaths: FRONT_DETAIL_PATHS,
      musclePaths: FRONT_MUSCLE_PATHS,
      activationMap: data.activationMap,
      isLight,
      showAxis: true,
    });
    drawSculptedAnatomy(ctx, {
      x: backX,
      y,
      scale: figScale,
      shellPaths: BACK_BODY_SHELL,
      detailPaths: BACK_DETAIL_PATHS,
      musclePaths: BACK_MUSCLE_PATHS,
      activationMap: data.activationMap,
      isLight,
      showAxis: true,
    });

    // FRONT / BACK labels + Low -> High legend
    ctx.textAlign = 'center';
    ctx.fillStyle = inkMuted;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('FRONT', frontX + figW / 2, y + figH + 24);
    ctx.fillText('BACK', backX + figW / 2, y + figH + 24);
    ctx.textAlign = 'left';
    drawIntensityLegend(ctx, (frontX + backX + figW) / 2, y + figH + 50, inkMuted);

    const colX = backX + figW + 32;
    const colW = margin + contentW - colX;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('MUSCLE STIMULUS', colX, y + 18);

    data.rankedMuscles.slice(0, 5).forEach((m, idx) => {
      const my = y + 68 + idx * 72;
      ctx.fillStyle = inkPrimary;
      const mFit = fitLines(ctx, m.label, colW - 56, 20, 15, 1, '600', '"Instrument Sans", sans-serif');
      ctx.font = `600 ${mFit.px}px "Instrument Sans", sans-serif`;
      ctx.fillText(mFit.lines[0], colX, my);

      ctx.textAlign = 'right';
      ctx.fillStyle = m.level === 'primary' ? redStopForActivation(m) : inkSecondary;
      ctx.font = '600 16px "JetBrains Mono", monospace';
      ctx.fillText(m.level === 'primary' ? `${m.sets}s` : 'Assist', colX + colW, my);
      ctx.textAlign = 'left';

      ctx.fillStyle = isLight ? 'rgba(9,9,11,0.08)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.roundRect(colX, my + 12, colW, 5, 2.5);
      ctx.fill();

      ctx.fillStyle = m.level === 'primary' ? (redStopForActivation(m) || RED_RAMP[2]) : RED_RAMP[0];
      ctx.beginPath();
      ctx.roundRect(colX, my + 12, Math.max(14, colW * (m.level === 'primary' ? m.intensity : 0.35)), 5, 2.5);
      ctx.fill();
    });

    y += figH + 76;

    // Full-Width Peak PR Accent Strip below Story silhouettes (Zero cramped chopping!)
    if (data.peakLift) {
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin, y);
      ctx.lineTo(W - margin, y);
      ctx.stroke();

      y += 24;
      ctx.fillStyle = data.peakLift.isPR ? amber : coral;
      ctx.fillRect(margin, y + 2, 4, 62);

      ctx.fillStyle = data.peakLift.isPR ? amber : inkMuted;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(data.peakLift.isPR ? 'PEAK PR LIFT' : 'TOP LIFT', margin + 18, y + 16);

      const valStr = data.peakLift.setSummary;
      ctx.font = '700 28px "JetBrains Mono", monospace';
      const valStrW = ctx.measureText(valStr).width;
      const pkNameMax = contentW - valStrW - 44;
      const pkFit = fitLines(ctx, data.peakLift.name, pkNameMax, 25, 19, 1, '600', '"Instrument Sans", sans-serif');
      ctx.fillStyle = inkPrimary;
      ctx.font = `600 ${pkFit.px}px "Instrument Sans", sans-serif`;
      ctx.fillText(pkFit.lines[0], margin + 18, y + 56);

      ctx.textAlign = 'right';
      ctx.fillStyle = inkPrimary;
      ctx.font = '700 28px "JetBrains Mono", monospace';
      ctx.fillText(valStr, W - margin, y + 56);
      if (data.peakLift.e1rm > 0) {
        ctx.fillStyle = inkSecondary;
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillText(`Est. 1RM ${formatWeightNumber(data.peakLift.e1rm, unit)} ${unit}`, W - margin, y + 16);
      }
      ctx.textAlign = 'left';

      y += 88;
    }
  } else {
    // 4:5 FEED EDITORIAL POSTER LAYOUT (Enlarged Silhouette Focus + Tight Contrast Spec Sheet)
    y += 32;
    const splitY = y;
    const figScale = 1.18;
    const figW = ANATOMY_VIEWBOX.w * figScale;
    const figH = ANATOMY_VIEWBOX.h * figScale;
    const frontX = W - margin - figW * 2 - 16;
    const backX = W - margin - figW;
    const leftW = Math.max(380, frontX - margin - 28);

    ctx.fillStyle = inkMuted;
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText(data.volumeKg > 0 ? 'TOTAL VOLUME' : 'COMPLETED SETS', margin, splitY + 14);

    setLetterSpacing(ctx, '-3px');
    const heroPx = fitFontSize(ctx, data.tonnageCompact, leftW, 82, 40);
    ctx.fillStyle = inkPrimary;
    ctx.font = `800 ${heroPx}px "Instrument Sans", sans-serif`;
    ctx.fillText(data.tonnageCompact, margin, splitY + 106);
    setLetterSpacing(ctx, '0px');

    // Clean 3-stat inline strip with balanced gutter
    const statsY = splitY + 174;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('DURATION', margin, statsY);
    ctx.fillText('SETS', margin + 142, statsY);
    ctx.fillText('LIFTS', margin + 278, statsY);

    ctx.fillStyle = inkPrimary;
    ctx.font = '700 30px "JetBrains Mono", monospace';
    ctx.fillText(data.durationText, margin, statsY + 42);
    ctx.fillText(String(data.workingSets), margin + 142, statsY + 42);
    ctx.fillText(String(data.exerciseCount), margin + 278, statsY + 42);

    // Flush Peak Lift Editorial Band
    if (data.peakLift) {
      const dividerY = splitY + 258;
      const pkY = splitY + 290;
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin, dividerY);
      ctx.lineTo(margin + leftW, dividerY);
      ctx.stroke();

      ctx.fillStyle = data.peakLift.isPR ? amber : coral;
      ctx.fillRect(margin, pkY, 4, 110);

      ctx.fillStyle = data.peakLift.isPR ? amber : inkMuted;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(data.peakLift.isPR ? 'PEAK PR LIFT' : 'TOP LIFT', margin + 18, pkY + 14);

      if (data.peakLift.e1rm > 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = inkSecondary;
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillText(`Est. 1RM ${formatWeightNumber(data.peakLift.e1rm, unit)} ${unit}`, margin + leftW, pkY + 14);
        ctx.textAlign = 'left';
      }

      const pkFit = fitLines(ctx, data.peakLift.name, leftW - 24, 21, 16, 2, '600', '"Instrument Sans", sans-serif');
      ctx.fillStyle = inkPrimary;
      ctx.font = `600 ${pkFit.px}px "Instrument Sans", sans-serif`;
      let pkTextY = pkY + 56;
      pkFit.lines.forEach((line) => {
        ctx.fillText(line, margin + 18, pkTextY);
        pkTextY += Math.round(pkFit.px * 1.28);
      });

      ctx.fillStyle = inkPrimary;
      ctx.font = '700 28px "JetBrains Mono", monospace';
      ctx.fillText(data.peakLift.setSummary, margin + 18, pkFit.lines.length > 1 ? pkTextY + 14 : pkY + 104);
    }

    const figY = splitY;
    drawSculptedAnatomy(ctx, {
      x: frontX,
      y: figY,
      scale: figScale,
      shellPaths: FRONT_BODY_SHELL,
      detailPaths: FRONT_DETAIL_PATHS,
      musclePaths: FRONT_MUSCLE_PATHS,
      activationMap: data.activationMap,
      isLight,
      showAxis: true,
    });
    drawSculptedAnatomy(ctx, {
      x: backX,
      y: figY,
      scale: figScale,
      shellPaths: BACK_BODY_SHELL,
      detailPaths: BACK_DETAIL_PATHS,
      musclePaths: BACK_MUSCLE_PATHS,
      activationMap: data.activationMap,
      isLight,
      showAxis: true,
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = inkMuted;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('FRONT', frontX + figW / 2, figY + figH + 22);
    ctx.fillText('BACK', backX + figW / 2, figY + figH + 22);
    ctx.textAlign = 'left';
    drawIntensityLegend(ctx, (frontX + backX + figW) / 2, figY + figH + 46, inkMuted);

    y = splitY + Math.max(430, figH + 68);
  }

  // Key Lifts Ledger (100% of completed workout exercises — never truncated)
  const allSessionLifts = data.validExercises && data.validExercises.length > 0
    ? data.validExercises
    : data.highlights;
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(W - margin, y);
  ctx.stroke();

  y += 40;
  ctx.fillStyle = inkMuted;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('SESSION LOG', margin, y);

  if (allSessionLifts.length > 0) {
    ctx.textAlign = 'right';
    ctx.fillText(`${allSessionLifts.length} ${allSessionLifts.length === 1 ? 'MOVEMENT' : 'MOVEMENTS'}`, W - margin, y);
    ctx.textAlign = 'left';
  }
  y += 22;

  const footerY = isStory ? H - 122 : H - 62;
  if (allSessionLifts.length === 0) {
    ctx.fillStyle = inkSecondary;
    ctx.font = '500 22px "Instrument Sans", sans-serif';
    ctx.fillText('Freestyle & Conditioning', margin, y + 36);
  } else {
    const availH = Math.max(180, footerY - 48 - y);
    const shortStep = allSessionLifts.length <= 3 ? (isStory ? 104 : 88) : (isStory ? 82 : 64);
    const usedLedgerH = drawFullSessionLedger(ctx, {
      x: margin,
      y,
      width: contentW,
      maxHeight: availH,
      lifts: allSessionLifts,
      inkPrimary,
      inkMuted,
      hairline,
      amber,
      preferredStep: shortStep,
    });

    if (!isStory && allSessionLifts.length <= 2 && availH >= 240) {
      const stripY = Math.min(footerY - 196, y + usedLedgerH + 40);
      if (stripY + 130 < footerY - 40) {
        ctx.strokeStyle = hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(margin, stripY);
        ctx.lineTo(W - margin, stripY);
        ctx.stroke();

        const colSplitX = margin + Math.round(contentW * 0.56);
        const topMuscles = (data.rankedMuscles || []).slice(0, 3);
        ctx.fillStyle = inkMuted;
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.fillText('MUSCLE STIMULUS', margin, stripY + 32);
        ctx.fillText('SESSION INTENSITY', colSplitX, stripY + 32);

        const barTrackW = colSplitX - margin - 40;
        topMuscles.forEach((m, idx) => {
          const my = stripY + 66 + idx * 34;
          ctx.fillStyle = inkPrimary;
          ctx.font = '500 16px "Instrument Sans", sans-serif';
          ctx.fillText(m.label, margin, my);

          ctx.textAlign = 'right';
          ctx.fillStyle = m.level === 'primary' ? redStopForActivation(m) : inkSecondary;
          ctx.font = '600 14px "JetBrains Mono", monospace';
          ctx.fillText(m.level === 'primary' ? `${m.sets}s` : 'Assist', margin + barTrackW, my);
          ctx.textAlign = 'left';

          ctx.fillStyle = isLight ? 'rgba(9,9,11,0.08)' : 'rgba(255,255,255,0.08)';
          ctx.beginPath();
          ctx.roundRect(margin, my + 8, barTrackW, 4, 2);
          ctx.fill();

          ctx.fillStyle = m.level === 'primary' ? (redStopForActivation(m) || RED_RAMP[2]) : RED_RAMP[0];
          ctx.beginPath();
          ctx.roundRect(margin, my + 8, Math.max(12, barTrackW * (m.level === 'primary' ? m.intensity : 0.35)), 4, 2);
          ctx.fill();
        });

        const avgPerSetKg = data.workingSets > 0 && data.volumeKg > 0 ? data.volumeKg / data.workingSets : 0;
        const avgDisp = avgPerSetKg > 0 ? `${formatWeightNumber(avgPerSetKg, unit)} ${unit}` : 'Bodyweight';
        ctx.fillStyle = inkMuted;
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillText('AVG / SET', colSplitX, stripY + 72);
        ctx.fillStyle = inkPrimary;
        ctx.font = '600 24px "JetBrains Mono", monospace';
        ctx.fillText(avgDisp, colSplitX, stripY + 104);

        ctx.fillStyle = inkMuted;
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillText('PACE', colSplitX + 200, stripY + 72);
        ctx.fillStyle = inkPrimary;
        ctx.font = '600 24px "JetBrains Mono", monospace';
        const paceMin = data.workingSets > 0 ? Math.max(1, Math.round((data.durationMinutes || 1) / data.workingSets)) : data.durationMinutes;
        ctx.fillText(`${paceMin}m / set`, colSplitX + 200, stripY + 104);
      }
    }
  }

  // Quiet Brand Signature Footer
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(margin, footerY - 36);
  ctx.lineTo(W - margin, footerY - 36);
  ctx.stroke();

  ctx.fillStyle = inkMuted;
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('HAKI · STRENGTH LOG', margin, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = inkMuted;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('PERSONAL LOG', W - margin, footerY);
  ctx.textAlign = 'left';
}

async function renderPhotoPoster(ctx, W, H, data, session, options) {
  const isStory = options.format === 'story';
  const isLight = options.theme === 'light';
  const photoLayout = options.photoLayout === 'full' ? 'full' : 'framed';
  const photoImg = await loadImageSafe(options.photoUrl);
  const allLifts = data.validExercises && data.validExercises.length > 0
    ? data.validExercises
    : (data.highlights || []);

  // Full-Bleed Overlay mode (default when selfie is chosen; clean unobstructed top, minimalist bottom telemetry card)
  if (photoLayout === 'full' && photoImg) {
    const margin = 52;
    drawCoverImage(ctx, photoImg, 0, 0, W, H, isLight ? 0.12 : 0.22);

    const topScrim = ctx.createLinearGradient(0, 0, 0, isStory ? 280 : 210);
    topScrim.addColorStop(0, isLight ? 'rgba(246, 248, 250, 0.72)' : 'rgba(13, 14, 17, 0.72)');
    topScrim.addColorStop(1, isLight ? 'rgba(246, 248, 250, 0)' : 'rgba(13, 14, 17, 0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, isStory ? 280 : 210);

    const botStart = isStory ? H * 0.48 : H * 0.44;
    const botScrim = ctx.createLinearGradient(0, botStart, 0, H);
    botScrim.addColorStop(0, isLight ? 'rgba(246, 248, 250, 0)' : 'rgba(13, 14, 17, 0)');
    botScrim.addColorStop(1, isLight ? 'rgba(246, 248, 250, 0.86)' : 'rgba(13, 14, 17, 0.90)');
    ctx.fillStyle = botScrim;
    ctx.fillRect(0, botStart, W, H - botStart);

    const inkPrimary = isLight ? '#141418' : '#ECECEF';
    const inkSecondary = isLight ? 'rgba(20, 20, 24, 0.78)' : 'rgba(236, 236, 239, 0.82)';
    const inkMuted = isLight ? 'rgba(20, 20, 24, 0.62)' : 'rgba(236, 236, 239, 0.68)';
    const hairline = isLight ? 'rgba(20, 20, 24, 0.14)' : 'rgba(255, 255, 255, 0.14)';
    const coral = isLight ? '#C42E10' : '#FF5533';
    const amber = isLight ? '#B45309' : '#F59E0B';

    const topY = isStory ? 112 : 48;
    drawBrandMark(ctx, margin, topY, inkPrimary, coral);
    ctx.fillStyle = inkSecondary;
    ctx.font = '500 18px "Instrument Sans", sans-serif';
    ctx.fillText(formatPosterDate(session), margin + 118, topY + 25);

    const compactLifts = allLifts.slice(0, isStory ? 5 : 4);
    const dockW = W - margin * 2;
    const pad = 32;
    const miniScale = 0.52;
    const miniW = ANATOMY_VIEWBOX.w * miniScale;
    const miniX = margin + dockW - pad - (miniW * 2 + 10);
    const innerX = margin + pad;
    const leftW = miniX - innerX - 24;

    setLetterSpacing(ctx, '-1.5px');
    const photoTitleFit = fitLines(ctx, formatPosterTitle(session, data.rankedMuscles), leftW, isStory ? 44 : 38, 24, 2, '600', '"Instrument Sans", sans-serif');
    setLetterSpacing(ctx, '0px');
    const titleBlockH = photoTitleFit.lines.length * Math.round(photoTitleFit.px * 1.15);
    const prBlockH = data.prCount > 0 ? 28 : 2;
    const topDeckH = Math.max(ANATOMY_VIEWBOX.h * miniScale, prBlockH + titleBlockH + 114);

    const bleedTwoCol = compactLifts.length >= 4;
    const bleedRows = bleedTwoCol ? Math.ceil(compactLifts.length / 2) : compactLifts.length;
    const bleedRowStep = 38;
    const liftsBlockH = compactLifts.length > 0 ? 34 + bleedRows * bleedRowStep : 0;
    const dockH = pad + topDeckH + liftsBlockH + pad;
    const dockY = (isStory ? H - 90 : H - 44) - dockH;

    ctx.save();
    ctx.fillStyle = isLight ? 'rgba(246, 248, 250, 0.90)' : 'rgba(13, 14, 17, 0.86)';
    ctx.beginPath();
    ctx.roundRect(margin, dockY, dockW, dockH, 24);
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(20, 20, 24, 0.14)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin + 24, dockY + 0.75);
    ctx.lineTo(margin + dockW - 24, dockY + 0.75);
    ctx.stroke();
    ctx.restore();

    let y = dockY + pad;
    if (data.prCount > 0) {
      ctx.fillStyle = coral;
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(data.prCount === 1 ? 'NEW PERSONAL RECORD' : `${data.prCount} PERSONAL RECORDS`, innerX, y + 10);
      y += 28;
    } else {
      y += 2;
    }

    ctx.fillStyle = inkPrimary;
    ctx.font = `600 ${photoTitleFit.px}px "Instrument Sans", sans-serif`;
    setLetterSpacing(ctx, '-1.5px');
    photoTitleFit.lines.forEach((l) => {
      ctx.fillText(l, innerX, y + Math.round(photoTitleFit.px * 0.84));
      y += Math.round(photoTitleFit.px * 1.15);
    });
    setLetterSpacing(ctx, '0px');

    const miniY = dockY + pad + Math.max(0, (topDeckH - ANATOMY_VIEWBOX.h * miniScale) / 2);
    drawSculptedAnatomy(ctx, {
      x: miniX,
      y: miniY,
      scale: miniScale,
      shellPaths: FRONT_BODY_SHELL,
      detailPaths: FRONT_DETAIL_PATHS,
      musclePaths: FRONT_MUSCLE_PATHS,
      activationMap: data.activationMap,
      isLight,
      transparentMode: true,
      whiteInk: !isLight,
    });
    drawSculptedAnatomy(ctx, {
      x: miniX + miniW + 10,
      y: miniY,
      scale: miniScale,
      shellPaths: BACK_BODY_SHELL,
      detailPaths: BACK_DETAIL_PATHS,
      musclePaths: BACK_MUSCLE_PATHS,
      activationMap: data.activationMap,
      isLight,
      transparentMode: true,
      whiteInk: !isLight,
    });

    y += 12;
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + leftW, y);
    ctx.stroke();

    y += 26;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('VOLUME', innerX, y);
    ctx.fillText('SETS', innerX + 198, y);
    ctx.fillText('TIME', innerX + 324, y);

    const volPx = fitFontSize(ctx, data.tonnageCompact, 184, 38, 22, '600');
    ctx.fillStyle = inkPrimary;
    ctx.font = `600 ${volPx}px "Instrument Sans", sans-serif`;
    ctx.fillText(data.tonnageCompact, innerX, y + 44);
    ctx.font = '600 38px "Instrument Sans", sans-serif';
    ctx.fillText(String(data.workingSets), innerX + 198, y + 44);
    ctx.fillText(data.durationText, innerX + 324, y + 44);

    if (compactLifts.length > 0) {
      const liftsY = dockY + pad + topDeckH + 8;
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, liftsY);
      ctx.lineTo(margin + dockW - pad, liftsY);
      ctx.stroke();

      drawFullSessionLedger(ctx, {
        x: innerX,
        y: liftsY + 14,
        width: dockW - pad * 2,
        maxHeight: Math.max(60, bleedRows * bleedRowStep + 8),
        lifts: compactLifts,
        inkPrimary,
        inkMuted,
        hairline,
        amber,
        preferredStep: bleedRowStep,
      });
    }
    return;
  }

  // Framed Studio Card (clean solid HAKI surface)
  const margin = 56;
  const contentW = W - margin * 2;
  ctx.fillStyle = isLight ? '#F6F8FA' : '#0D0E11';
  ctx.fillRect(0, 0, W, H);
  getGrainPattern(ctx, isLight);

  const inkPrimary = isLight ? '#141418' : '#ECECEF';
  const inkSecondary = isLight ? '#484A54' : '#B4B6C0';
  const inkMuted = isLight ? '#5B5E69' : '#9698A4';
  const hairline = isLight ? 'rgba(20, 20, 24, 0.12)' : 'rgba(255, 255, 255, 0.12)';
  const coral = isLight ? '#C42E10' : '#FF5533';
  const amber = isLight ? '#B45309' : '#F59E0B';

  const topY = isStory ? 110 : 48;
  drawBrandMark(ctx, margin, topY, inkPrimary, coral);
  ctx.fillStyle = inkSecondary;
  ctx.font = '500 18px "Instrument Sans", sans-serif';
  ctx.fillText(formatPosterDate(session), margin + 118, topY + 25);

  const footerY = isStory ? H - 96 : H - 46;

  // MAGAZINE SPLIT LAYOUT FOR 4:5 GYM PHOTO (natural portrait crop + telemetry panel + 100% exercises below)
  if (!isStory && photoImg) {
    const useTwoColLifts = allLifts.length >= 7;
    const estRows = useTwoColLifts ? Math.ceil(allLifts.length / 2) : allLifts.length;
    const rowStepEst = useTwoColLifts ? 44 : 50;
    const ledgerZoneH = allLifts.length > 0 ? Math.min(540, 44 + estRows * rowStepEst) : 0;

    const splitY = topY + 66;
    const splitH = Math.min(580, Math.max(460, footerY - 34 - ledgerZoneH - splitY));
    const photoW = 500;
    const panelX = margin + photoW + 22;
    const panelW = contentW - photoW - 22;

    // Left Column: Portrait Mirror Selfie Frame (~3:4 natural ratio, upper-body focusY = 0.20)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(margin, splitY, photoW, splitH, 26);
    ctx.clip();
    drawCoverImage(ctx, photoImg, margin, splitY, photoW, splitH, 0.20);
    const pShade = ctx.createLinearGradient(0, splitY + splitH - 120, 0, splitY + splitH);
    pShade.addColorStop(0, 'rgba(0,0,0,0)');
    pShade.addColorStop(1, 'rgba(0,0,0,0.44)');
    ctx.fillStyle = pShade;
    ctx.fillRect(margin, splitY + splitH - 120, photoW, 120);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(9,9,11,0.16)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(margin, splitY, photoW, splitH, 26);
    ctx.stroke();
    ctx.restore();

    // Right Column: Sculpted Telemetry Specimen Plate
    ctx.save();
    ctx.fillStyle = isLight ? '#EFECE4' : '#0E1017';
    ctx.beginPath();
    ctx.roundRect(panelX, splitY, panelW, splitH, 26);
    ctx.fill();
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const pPad = 32;
    const pInnerX = panelX + pPad;
    const pInnerW = panelW - pPad * 2;
    let py = splitY + pPad;

    // PR badge only when session recorded a PR (zero filler caption)
    if (data.prCount > 0) {
      ctx.fillStyle = amber;
      ctx.beginPath();
      ctx.roundRect(pInnerX, py + 2, 4, 15, 2);
      ctx.fill();
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(
        data.prCount === 1 ? 'NEW PERSONAL RECORD' : `${data.prCount} PERSONAL RECORDS`,
        pInnerX + 12,
        py + 14
      );
      py += 30;
    }

    setLetterSpacing(ctx, '-1.8px');
    const titleFit = fitLines(ctx, formatPosterTitle(session, data.rankedMuscles), pInnerW, 42, 26, 2, '800', '"Instrument Sans", sans-serif');
    ctx.fillStyle = inkPrimary;
    ctx.font = `800 ${titleFit.px}px "Instrument Sans", sans-serif`;
    titleFit.lines.forEach((l) => {
      ctx.fillText(l, pInnerX, py + Math.round(titleFit.px * 0.84));
      py += Math.round(titleFit.px * 1.14);
    });
    setLetterSpacing(ctx, '0px');

    if (data.musclesLine) {
      ctx.fillStyle = inkSecondary;
      ctx.font = '500 17px "Instrument Sans", sans-serif';
      ctx.fillText(clipSingleLine(ctx, data.musclesLine, pInnerW).text, pInnerX, py + 16);
      py += 32;
    } else {
      py += 8;
    }

    py += 10;
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pInnerX, py);
    ctx.lineTo(pInnerX + pInnerW, py);
    ctx.stroke();

    py += 26;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(data.volumeKg > 0 ? 'TOTAL VOLUME' : 'COMPLETED SETS', pInnerX, py);

    setLetterSpacing(ctx, '-2.5px');
    const heroVolPx = fitFontSize(ctx, data.tonnageCompact, pInnerW, 56, 30);
    ctx.fillStyle = inkPrimary;
    ctx.font = `800 ${heroVolPx}px "Instrument Sans", sans-serif`;
    ctx.fillText(data.tonnageCompact, pInnerX, py + 58);
    setLetterSpacing(ctx, '0px');

    py += 86;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('SETS', pInnerX, py);
    ctx.fillText('DURATION', pInnerX + Math.round(pInnerW * 0.52), py);

    ctx.fillStyle = inkPrimary;
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText(String(data.workingSets), pInnerX, py + 34);
    ctx.fillText(data.durationText, pInnerX + Math.round(pInnerW * 0.52), py + 34);
    py += 50;

    // Recessed Anatomy Showcase Chamber at bottom of right specimen plate
    const stageTop = py + 6;
    const stageH = splitY + splitH - pPad - stageTop;
    if (stageH >= 150) {
      ctx.save();
      ctx.fillStyle = isLight ? 'rgba(9,9,11,0.045)' : 'rgba(255,255,255,0.03)';
      ctx.beginPath();
      ctx.roundRect(pInnerX, stageTop, pInnerW, stageH, 18);
      ctx.fill();
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      const anatScale = Math.min(
        0.78,
        (stageH - 46) / ANATOMY_VIEWBOX.h,
        (pInnerW - 24) / (ANATOMY_VIEWBOX.w * 2 + 16)
      );
      const aW = ANATOMY_VIEWBOX.w * anatScale;
      const aH = ANATOMY_VIEWBOX.h * anatScale;
      const aGap = 16;
      const ax = pInnerX + (pInnerW - (aW * 2 + aGap)) / 2;
      const ay = stageTop + (stageH - aH) / 2 - 8;

      drawSculptedAnatomy(ctx, {
        x: ax,
        y: ay,
        scale: anatScale,
        shellPaths: FRONT_BODY_SHELL,
        detailPaths: FRONT_DETAIL_PATHS,
        musclePaths: FRONT_MUSCLE_PATHS,
        activationMap: data.activationMap,
        isLight,
        showAxis: false,
      });
      drawSculptedAnatomy(ctx, {
        x: ax + aW + aGap,
        y: ay,
        scale: anatScale,
        shellPaths: BACK_BODY_SHELL,
        detailPaths: BACK_DETAIL_PATHS,
        musclePaths: BACK_MUSCLE_PATHS,
        activationMap: data.activationMap,
        isLight,
        showAxis: false,
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = inkMuted;
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText('FRONT', ax + aW / 2, ay + aH + 18);
      ctx.fillText('BACK', ax + aW + aGap + aW / 2, ay + aH + 18);
      ctx.textAlign = 'left';
    }

    // Bottom Full-Width Session Ledger (ALL completed exercises — ZERO truncation!)
    if (allLifts.length > 0) {
      const ledgerY = splitY + splitH + 28;
      ctx.fillStyle = inkMuted;
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText('SESSION LOG', margin, ledgerY + 12);
      ctx.textAlign = 'right';
      ctx.fillText(`${allLifts.length} ${allLifts.length === 1 ? 'MOVEMENT' : 'MOVEMENTS'}`, W - margin, ledgerY + 12);
      ctx.textAlign = 'left';

      const maxLedgerH = Math.max(100, footerY - 38 - (ledgerY + 20));
      drawFullSessionLedger(ctx, {
        x: margin,
        y: ledgerY + 18,
        width: contentW,
        maxHeight: maxLedgerH,
        lifts: allLifts,
        inkPrimary,
        inkMuted,
        hairline,
        amber,
        preferredStep: 52,
      });
    }
  } else {
    // TALL PORTRAIT (9:16 Story) OR STUDIO PLACEHOLDER (4:5 & 9:16)
    const frameX = margin;
    const frameY = topY + (isStory ? 74 : 64);
    const frameW = contentW;

    const useTwoCol = allLifts.length >= 6;
    const liftRows = useTwoCol ? Math.ceil(allLifts.length / 2) : allLifts.length;
    const rowStepEst = isStory ? (useTwoCol ? 44 : 50) : (useTwoCol ? 40 : 46);
    const liftsSectionH = allLifts.length > 0 ? 44 + liftRows * rowStepEst : 0;

    const miniScale = isStory ? 0.60 : 0.52;
    const miniW = ANATOMY_VIEWBOX.w * miniScale;
    const miniH = ANATOMY_VIEWBOX.h * miniScale;
    const miniX = W - margin - (miniW * 2 + 12);
    const leftW = photoImg ? (miniX - margin - 24) : contentW;

    setLetterSpacing(ctx, '-2px');
    const titleFit = fitLines(ctx, formatPosterTitle(session, data.rankedMuscles), leftW, isStory ? 48 : 42, 26, 2, '800', '"Instrument Sans", sans-serif');
    setLetterSpacing(ctx, '0px');

    const prHeadH = data.prCount > 0 ? 32 : 0;
    const titleH = titleFit.lines.length * Math.round(titleFit.px * 1.15);
    const muscH = data.musclesLine ? 32 : 10;
    const statsBlockH = Math.max(photoImg ? miniH + 8 : 0, prHeadH + titleH + muscH + 104);
    const deckGap = isStory ? 34 : 24;
    const frameH = Math.max(300, footerY - 38 - statsBlockH - liftsSectionH - frameY - deckGap);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 28);
    ctx.clip();

    if (photoImg) {
      drawCoverImage(ctx, photoImg, frameX, frameY, frameW, frameH, 0.22);
      const edgeShade = ctx.createLinearGradient(0, frameY + frameH - 120, 0, frameY + frameH);
      edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
      edgeShade.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = edgeShade;
      ctx.fillRect(frameX, frameY + frameH - 120, frameW, 120);
    } else {
      const wellGrad = ctx.createLinearGradient(frameX, frameY, frameX, frameY + frameH);
      wellGrad.addColorStop(0, isLight ? '#E6E2D8' : '#111219');
      wellGrad.addColorStop(1, isLight ? '#DDD8CC' : '#0B0C11');
      ctx.fillStyle = wellGrad;
      ctx.fillRect(frameX, frameY, frameW, frameH);

      const studioScale = Math.min(isStory ? 1.80 : 1.46, (frameH - 108) / ANATOMY_VIEWBOX.h);
      const sW = ANATOMY_VIEWBOX.w * studioScale;
      const sH = ANATOMY_VIEWBOX.h * studioScale;
      const sGap = 36;
      const sx = frameX + (frameW - (sW * 2 + sGap)) / 2;
      const sy = frameY + (frameH - sH) / 2 - 18;

      drawSculptedAnatomy(ctx, {
        x: sx,
        y: sy,
        scale: studioScale,
        shellPaths: FRONT_BODY_SHELL,
        detailPaths: FRONT_DETAIL_PATHS,
        musclePaths: FRONT_MUSCLE_PATHS,
        activationMap: data.activationMap,
        isLight,
        showAxis: true,
      });
      drawSculptedAnatomy(ctx, {
        x: sx + sW + sGap,
        y: sy,
        scale: studioScale,
        shellPaths: BACK_BODY_SHELL,
        detailPaths: BACK_DETAIL_PATHS,
        musclePaths: BACK_MUSCLE_PATHS,
        activationMap: data.activationMap,
        isLight,
        showAxis: true,
      });
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(9,9,11,0.14)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 28);
    ctx.stroke();
    ctx.restore();

    const deckY = frameY + frameH + deckGap;
    let y = deckY;
    if (data.prCount > 0) {
      ctx.fillStyle = amber;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(data.prCount === 1 ? '★ NEW PERSONAL RECORD' : `★ ${data.prCount} PERSONAL RECORDS`, margin, y + 12);
      y += 32;
    }

    setLetterSpacing(ctx, '-2px');
    ctx.fillStyle = inkPrimary;
    ctx.font = `800 ${titleFit.px}px "Instrument Sans", sans-serif`;
    titleFit.lines.forEach((l) => {
      ctx.fillText(l, margin, y + Math.round(titleFit.px * 0.84));
      y += Math.round(titleFit.px * 1.15);
    });
    setLetterSpacing(ctx, '0px');

    if (data.musclesLine) {
      ctx.fillStyle = inkSecondary;
      ctx.font = '500 18px "Instrument Sans", sans-serif';
      ctx.fillText(clipSingleLine(ctx, data.musclesLine, leftW).text, margin, y + 16);
      y += 32;
    } else {
      y += 10;
    }

    if (photoImg) {
      const miniY = deckY + Math.max(0, (statsBlockH - miniH) / 2);
      drawSculptedAnatomy(ctx, {
        x: miniX,
        y: miniY,
        scale: miniScale,
        shellPaths: FRONT_BODY_SHELL,
        detailPaths: FRONT_DETAIL_PATHS,
        musclePaths: FRONT_MUSCLE_PATHS,
        activationMap: data.activationMap,
        isLight,
      });
      drawSculptedAnatomy(ctx, {
        x: miniX + miniW + 12,
        y: miniY,
        scale: miniScale,
        shellPaths: BACK_BODY_SHELL,
        detailPaths: BACK_DETAIL_PATHS,
        musclePaths: BACK_MUSCLE_PATHS,
        activationMap: data.activationMap,
        isLight,
      });
    }

    y += 12;
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin, y);
    ctx.lineTo(margin + leftW, y);
    ctx.stroke();

    y += 28;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('VOLUME', margin, y);
    ctx.fillText('SETS', margin + 216, y);
    ctx.fillText('TIME', margin + 356, y);

    const volPx = fitFontSize(ctx, data.tonnageCompact, 200, 44, 24);
    ctx.fillStyle = inkPrimary;
    ctx.font = `800 ${volPx}px "Instrument Sans", sans-serif`;
    ctx.fillText(data.tonnageCompact, margin, y + 48);
    ctx.font = '800 44px "Instrument Sans", sans-serif';
    ctx.fillText(String(data.workingSets), margin + 216, y + 48);
    ctx.fillText(data.durationText, margin + 356, y + 48);

    if (allLifts.length > 0) {
      const liftsStartY = deckY + statsBlockH + 14;
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin, liftsStartY);
      ctx.lineTo(W - margin, liftsStartY);
      ctx.stroke();

      ctx.fillStyle = inkMuted;
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText('SESSION LOG', margin, liftsStartY + 22);
      ctx.textAlign = 'right';
      ctx.fillText(`${allLifts.length} ${allLifts.length === 1 ? 'MOVEMENT' : 'MOVEMENTS'}`, W - margin, liftsStartY + 22);
      ctx.textAlign = 'left';

      const availH = Math.max(80, footerY - 38 - (liftsStartY + 28));
      drawFullSessionLedger(ctx, {
        x: margin,
        y: liftsStartY + 24,
        width: contentW,
        maxHeight: availH,
        lifts: allLifts,
        inkPrimary,
        inkMuted,
        hairline,
        amber,
        preferredStep: rowStepEst,
      });
    }
  }

  // Signature Footer
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(margin, footerY - 28);
  ctx.lineTo(W - margin, footerY - 28);
  ctx.stroke();

  ctx.fillStyle = inkMuted;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('HAKI · STRENGTH LOG', margin, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = inkMuted;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('PERSONAL LOG', W - margin, footerY);
  ctx.textAlign = 'left';
}

export async function renderShareCardToCanvas(canvas, session, options = {}) {
  if (!canvas || !session) return;
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.all([
        document.fonts.ready,
        document.fonts.load('500 44px "Instrument Sans"'),
        document.fonts.load('600 28px "Instrument Sans"'),
        document.fonts.load('500 20px "JetBrains Mono"'),
      ]);
    } catch { }
  }

  const isStory = options.format === 'story';
  const isLight = options.theme === 'light';
  const style = options.style === 'photo' ? 'photo' : 'editorial';
  const unit = String(options.unit || 'kg').toLowerCase() === 'lb' ? 'lb' : 'kg';
  const customExercises = options.profile?.customExercises || [];
  const scale = Math.max(1, Math.min(3, Number(options.exportScale) || 1));

  const W = SHARE_CARD_WIDTH;
  const H = isStory ? SHARE_STORY_HEIGHT : SHARE_FEED_HEIGHT;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (scale !== 1) ctx.scale(scale, scale);

  const data = extractPosterData(session, unit, customExercises);

  if (style === 'photo') {
    await renderPhotoPoster(ctx, W, H, data, session, options);
    return;
  }

  const palette = {
    isLight,
    inkPrimary: isLight ? '#141418' : '#ECECEF',
    inkSecondary: isLight ? '#484A54' : '#B4B6C0',
    inkMuted: isLight ? '#5B5E69' : '#9698A4',
    hairline: isLight ? 'rgba(20, 20, 24, 0.12)' : 'rgba(255, 255, 255, 0.10)',
    hairlineStrong: isLight ? 'rgba(20, 20, 24, 0.22)' : 'rgba(255, 255, 255, 0.20)',
    coral: isLight ? '#C42E10' : '#FF5533',
    amber: isLight ? '#B45309' : '#F59E0B',
  };

  renderEditorialPoster(ctx, W, H, data, session, options, palette);
}

function formatDateKeyDaysAgo(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortUpper(dateKey) {
  if (!dateKey) return '';
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
}

export function getRecapWorkouts(workouts = [], { period = 'week', monthPrefix = null } = {}) {
  const completed = (Array.isArray(workouts) ? workouts : []).filter(hasCompletedSets);
  let filtered = [];
  let rangeLabel = '';

  if (period === 'month' && monthPrefix) {
    filtered = completed.filter((w) => String(w.dateKey || '').startsWith(monthPrefix));
    const [y, m] = String(monthPrefix).split('-');
    const monthDate = new Date(Number(y), Math.max(0, Number(m) - 1), 1);
    rangeLabel = !Number.isNaN(monthDate.getTime())
      ? monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase()
      : monthPrefix;
  } else if (period === 'month') {
    const cutoff = formatDateKeyDaysAgo(29);
    filtered = completed.filter((w) => (w.dateKey || '') >= cutoff);
    rangeLabel = `LAST 30 DAYS · ${formatShortUpper(cutoff)} – ${formatShortUpper(formatDateKeyDaysAgo(0))}`;
  } else {
    const cutoff = formatDateKeyDaysAgo(6);
    filtered = completed.filter((w) => (w.dateKey || '') >= cutoff);
    rangeLabel = `LAST 7 DAYS · ${formatShortUpper(cutoff)} – ${formatShortUpper(formatDateKeyDaysAgo(0))}`;
  }

  filtered.sort((a, b) =>
    (a.dateKey || '').localeCompare(b.dateKey || '') ||
    (a.startTime || '').localeCompare(b.startTime || '')
  );

  return { workouts: filtered, rangeLabel };
}

function formatRecapVolume(kg, unit = 'kg') {
  const numKg = Number(kg) || 0;
  if (numKg <= 0) return 'BW';
  const disp = unit === 'lb' ? numKg * 2.20462 : numKg;
  if (disp >= 10000) {
    return unit === 'kg'
      ? `${(disp / 1000).toFixed(1)} t`
      : `${(disp / 1000).toFixed(1)}k lb`;
  }
  return `${Math.round(disp).toLocaleString()} ${unit}`;
}

function fitKpiFontSize(ctx, text, maxW, startPx = 38, minPx = 22) {
  let px = startPx;
  while (px > minPx) {
    ctx.font = `700 ${px}px "JetBrains Mono", monospace`;
    if (ctx.measureText(text).width <= maxW) return px;
    px -= 2;
  }
  return minPx;
}

function extractRecapData(filteredWorkouts = [], unit = 'kg', customExercises = []) {
  const toDisp = (kg) => formatWeightNumber(kg, unit);
  let totalWorkingSets = 0;
  let totalVolumeKg = 0;
  let totalMinutes = 0;
  let totalPRs = 0;

  const exMap = new Map();
  const muscleMap = new Map();
  const dayStats = new Map();
  const sessions = [];

  for (const w of filteredWorkouts) {
    let wVolKg = 0;
    let wPRs = 0;
    let wWorkingSets = 0;
    const exSummaries = [];
    const sessMuscleCounts = new Map();
    let bestSessionLift = null;
    let bestSessionLiftScore = -1;

    for (const ex of w.exercises || []) {
      const cat = getExerciseById(ex.exerciseId || ex.id, customExercises);
      const isBW = isExerciseBodyweight(ex, cat);
      const primaryMuscle = ex.primaryMuscle || cat?.primaryMuscle || 'other';
      const doneSets = (ex.sets || []).filter((s) => s.isCompleted !== false);
      const workingSets = doneSets.filter((s) => s.setType !== 'warmup');
      if (doneSets.length === 0) continue;

      let bestSet = doneSets[0];
      let bestScore = -1;
      for (const s of doneSets) {
        const wKg = Number(s.weightKg) || 0;
        const reps = Number(s.reps) || 0;
        const score = wKg > 0 ? computeE1RM(wKg, reps) : reps;
        if (score > bestScore) {
          bestScore = score;
          bestSet = s;
        }
        wVolKg += getSetTonnageKg(s);
        if (s.setType !== 'warmup') {
          totalWorkingSets += 1;
          wWorkingSets += 1;
          if (s.isPR) {
            totalPRs += 1;
            wPRs += 1;
          }
        }
      }

      if (workingSets.length > 0 && primaryMuscle !== 'other') {
        muscleMap.set(primaryMuscle, (muscleMap.get(primaryMuscle) || 0) + workingSets.length);
        sessMuscleCounts.set(primaryMuscle, (sessMuscleCounts.get(primaryMuscle) || 0) + workingSets.length);
      }

      const bestW = Number(bestSet?.weightKg) || 0;
      const bestR = Number(bestSet?.reps) || 0;
      const compactTop = bestW > 0
        ? (isBW ? `BW+${toDisp(bestW)}${unit}×${bestR}` : `${toDisp(bestW)}${unit}×${bestR}`)
        : (isBW ? `BW×${bestR}` : `${bestR}r`);

      const summaryItem = {
        name: ex.name,
        setsCount: workingSets.length || doneSets.length,
        topCompact: compactTop,
        isPR: workingSets.some((s) => s.isPR),
      };
      exSummaries.push(summaryItem);

      const liftRankScore = (summaryItem.isPR ? 100000 : 0) + bestScore;
      if (liftRankScore > bestSessionLiftScore) {
        bestSessionLiftScore = liftRankScore;
        bestSessionLift = summaryItem;
      }

      if (workingSets.length > 0) {
        const key = ex.exerciseId || ex.name;
        const prev = exMap.get(key) || {
          name: ex.name,
          sessionIds: new Set(),
          totalSets: 0,
          bestE1rm: 0,
          bestWeightKg: 0,
          bestReps: 0,
          isBW,
          hasPR: false,
        };
        prev.sessionIds.add(w.id);
        prev.totalSets += workingSets.length;
        if (workingSets.some((s) => s.isPR)) prev.hasPR = true;
        for (const s of workingSets) {
          const wKg = Number(s.weightKg) || 0;
          const reps = Number(s.reps) || 0;
          const e1rm = wKg > 0 ? computeE1RM(wKg, reps) : reps;
          if (e1rm > prev.bestE1rm || (e1rm === prev.bestE1rm && reps > prev.bestReps)) {
            prev.bestE1rm = e1rm;
            prev.bestWeightKg = wKg;
            prev.bestReps = reps;
          }
        }
        exMap.set(key, prev);
      }
    }

    if (w.dateKey) {
      const ds = dayStats.get(w.dateKey) || { sets: 0, hasPR: false };
      ds.sets += wWorkingSets;
      if (wPRs > 0) ds.hasPR = true;
      dayStats.set(w.dateKey, ds);
    }

    totalVolumeKg += wVolKg;
    totalMinutes += Number(w.durationMinutes) || 0;
    const shortDate = w.dateKey ? formatShortUpper(w.dateKey) : '';
    const dtObj = w.dateKey ? new Date(`${w.dateKey}T12:00:00`) : null;
    const weekdayShort = dtObj && !Number.isNaN(dtObj.getTime())
      ? ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][dtObj.getDay()]
      : '';
    const topMuscleEntry = Array.from(sessMuscleCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    const primaryMuscleLabel = topMuscleEntry
      ? (MUSCLE_META[topMuscleEntry[0]]?.label || topMuscleEntry[0])
      : '';
    const topLiftLabel = bestSessionLift
      ? `${bestSessionLift.name} · ${bestSessionLift.topCompact}`
      : '';
    const title = formatPosterTitle(w, []);
    sessions.push({
      dateKey: w.dateKey || '',
      shortDate,
      weekdayShort,
      name: title,
      durationMinutes: Number(w.durationMinutes) || 45,
      volumeKg: wVolKg,
      workingSets: wWorkingSets,
      volumeText: wVolKg > 0 ? formatRecapVolume(wVolKg, unit) : 'BW',
      prCount: wPRs,
      primaryMuscleLabel,
      topLiftLabel,
      exercises: exSummaries,
    });
  }

  const topExercises = Array.from(exMap.values())
    .map((item) => ({
      name: item.name,
      sessions: item.sessionIds.size,
      totalSets: item.totalSets,
      hasPR: item.hasPR,
      bestLabel: item.bestWeightKg > 0
        ? (item.isBW
          ? `BW+${toDisp(item.bestWeightKg)} ${unit} × ${item.bestReps}`
          : `${toDisp(item.bestWeightKg)} ${unit} × ${item.bestReps}`)
        : `${item.bestReps} reps`,
      bestE1rm: item.bestE1rm,
    }))
    .sort((a, b) => b.totalSets - a.totalSets || b.sessions - a.sessions || b.bestE1rm - a.bestE1rm);

  const muscleBreakdown = Array.from(muscleMap.entries())
    .map(([id, sets]) => ({
      id,
      label: MUSCLE_META[id]?.label || id,
      sets,
    }))
    .sort((a, b) => b.sets - a.sets);

  const muscleSetsTotal = muscleBreakdown.reduce((sum, m) => sum + m.sets, 0);
  const avgSetsPerSession = filteredWorkouts.length > 0
    ? Math.round((totalWorkingSets / filteredWorkouts.length) * 10) / 10
    : 0;
  const avgVolPerSessionText = filteredWorkouts.length > 0 && totalVolumeKg > 0
    ? formatRecapVolume(totalVolumeKg / filteredWorkouts.length, unit)
    : 'Bodyweight';

  return {
    sessionCount: filteredWorkouts.length,
    totalWorkingSets,
    totalVolumeKg,
    totalVolumeText: formatRecapVolume(totalVolumeKg, unit),
    avgSetsPerSession,
    avgVolPerSessionText,
    activeDays: dayStats.size,
    muscleSetsTotal,
    totalMinutes,
    totalPRs,
    dayStats,
    sessions,
    topExercises,
    muscleBreakdown,
  };
}

export async function renderRecapShareCardToCanvas(canvas, allWorkouts = [], options = {}) {
  if (!canvas) return;
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.all([
        document.fonts.ready,
        document.fonts.load('500 44px "Instrument Sans"'),
        document.fonts.load('600 28px "Instrument Sans"'),
        document.fonts.load('500 20px "JetBrains Mono"'),
      ]);
    } catch { }
  }

  const period = options.period === 'month' ? 'month' : 'week';
  const monthPrefix = options.monthPrefix || null;
  const isStory = options.format === 'story';
  const isLight = options.theme === 'light';
  const unit = String(options.unit || 'kg').toLowerCase() === 'lb' ? 'lb' : 'kg';
  const customExercises = options.profile?.customExercises || [];
  const scale = Math.max(1, Math.min(3, Number(options.exportScale) || 1));

  const W = SHARE_CARD_WIDTH;
  const H = isStory ? SHARE_STORY_HEIGHT : SHARE_FEED_HEIGHT;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (scale !== 1) ctx.scale(scale, scale);

  const { workouts, rangeLabel } = getRecapWorkouts(allWorkouts, { period, monthPrefix });
  const data = extractRecapData(workouts, unit, customExercises);

  const bgColor = isLight ? '#F6F8FA' : '#0D0E11';
  const cardBg = isLight ? '#EBEDF1' : '#16181C';
  const cardInnerBg = isLight ? '#E0E3E9' : '#1E2026';
  const inkPrimary = isLight ? '#141418' : '#ECECEF';
  const inkSecondary = isLight ? '#484A54' : '#B4B6C0';
  const inkMuted = isLight ? '#5B5E69' : '#9698A4';
  const hairline = isLight ? 'rgba(20, 20, 24, 0.12)' : 'rgba(255, 255, 255, 0.08)';
  const coral = isLight ? '#C42E10' : '#FF5533';
  const ember = isLight ? '#C42E10' : '#FF5533';

  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);
  getGrainPattern(ctx, isLight);

  const margin = 56;
  const innerW = W - margin * 2;
  let y = isStory ? 96 : 56;

  // Minimal HAKI Masthead
  drawBrandMark(ctx, margin, y, inkPrimary, coral);
  ctx.fillStyle = inkMuted;
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText(period === 'month' ? 'MONTHLY RECAP' : 'WEEKLY RECAP', margin + 120, y + 24);

  ctx.textAlign = 'right';
  ctx.fillStyle = inkSecondary;
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText(clipSingleLine(ctx, rangeLabel, 440).text, W - margin, y + 24);
  ctx.textAlign = 'left';

  y += isStory ? 74 : 64;

  // Clean Headline
  const headline = period === 'month'
    ? (monthPrefix ? rangeLabel : '30-Day Training Log')
    : '7-Day Training Log';
  ctx.fillStyle = inkPrimary;
  setLetterSpacing(ctx, '-1.5px');
  const titlePx = isStory ? 52 : 46;
  ctx.font = `600 ${titlePx}px "Instrument Sans", sans-serif`;
  ctx.fillText(clipSingleLine(ctx, headline, innerW).text, margin, y);
  setLetterSpacing(ctx, '0px');

  y += 22;

  // Unified 4-Column Hairline KPI Bar (flat HAKI surface)
  const kpiH = 88;
  ctx.fillStyle = cardBg;
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(margin, y, innerW, kpiH, 16);
  ctx.fill();
  ctx.stroke();

  const colW = innerW / 4;
  const kpis = [
    {
      label: 'SESSIONS',
      value: String(data.sessionCount),
      sub: `${formatDuration(data.totalMinutes || 0)} total`,
    },
    {
      label: 'WORKING SETS',
      value: String(data.totalWorkingSets),
      sub: `${data.avgSetsPerSession}/session`,
    },
    {
      label: 'VOLUME',
      value: data.totalVolumeText,
      sub: data.totalVolumeKg > 0 ? `${data.avgVolPerSessionText}/sess` : 'Bodyweight',
    },
    {
      label: data.totalPRs > 0 ? 'PERSONAL RECORDS' : 'ACTIVE DAYS',
      value: data.totalPRs > 0 ? String(data.totalPRs) : `${data.activeDays}d`,
      sub: data.totalPRs > 0 ? `${data.activeDays} active days` : `${period === 'month' ? '30d' : '7d'} span`,
      highlight: data.totalPRs > 0,
    },
  ];

  kpis.forEach((kpi, i) => {
    const kx = margin + i * colW;
    if (i > 0) {
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(kx, y + 16);
      ctx.lineTo(kx, y + kpiH - 16);
      ctx.stroke();
    }
    ctx.fillStyle = inkMuted;
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(kpi.label, kx + 20, y + 26);

    const kpiPx = fitKpiFontSize(ctx, kpi.value, colW - 36, 30, 18);
    ctx.fillStyle = kpi.highlight ? ember : inkPrimary;
    ctx.font = `600 ${kpiPx}px "JetBrains Mono", monospace`;
    ctx.fillText(kpi.value, kx + 20, y + 58);

    ctx.fillStyle = inkSecondary;
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(clipSingleLine(ctx, kpi.sub, colW - 36).text, kx + 20, y + 77);
  });

  y += kpiH + 20;
  const footerY = H - (isStory ? 72 : 52);

  if (period === 'week') {
    // Compact 7-day cadence pills
    const stripH = 54;
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(margin, y, innerW, stripH, 14);
    ctx.fill();
    ctx.stroke();

    const days7 = [];
    for (let ago = 6; ago >= 0; ago--) {
      const dk = formatDateKeyDaysAgo(ago);
      const dt = new Date(`${dk}T12:00:00`);
      const wd = Number.isNaN(dt.getTime()) ? '' : ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][dt.getDay()];
      const ds = data.dayStats.get(dk) || { sets: 0, hasPR: false };
      days7.push({ dk, wd, sets: ds.sets, hasPR: ds.hasPR });
    }
    const daySlotW = (innerW - 24) / 7;
    days7.forEach((d, idx) => {
      const dx = margin + 12 + idx * daySlotW;
      const cx = dx + daySlotW / 2;
      if (d.sets > 0) {
        ctx.fillStyle = cardInnerBg;
        ctx.beginPath();
        ctx.roundRect(dx + 4, y + 7, daySlotW - 8, stripH - 14, 9);
        ctx.fill();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = d.sets > 0 ? inkPrimary : inkMuted;
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(d.wd, cx - (d.sets > 0 ? 12 : 0), y + 32);

      if (d.sets > 0) {
        ctx.fillStyle = d.hasPR ? ember : inkSecondary;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(`${d.sets}s`, cx + 18, y + 32);
      }
    });
    ctx.textAlign = 'left';

    y += stripH + 22;

    // Weekly Session Box Section
    const sessList = data.sessions;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(`LOGGED SESSIONS (${sessList.length})`, margin, y);
    if (sessList.length > 0 && data.muscleBreakdown.length > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = inkSecondary;
      ctx.fillText(
        data.muscleBreakdown.slice(0, 3).map((m) => `${m.label} ${m.sets}s`).join(' · '),
        W - margin,
        y
      );
      ctx.textAlign = 'left';
    }
    y += 16;

    const availH = Math.max(180, footerY - 34 - y);
    if (sessList.length === 0) {
      ctx.fillStyle = cardBg;
      ctx.strokeStyle = hairline;
      ctx.beginPath();
      ctx.roundRect(margin, y, innerW, 110, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = inkSecondary;
      ctx.font = '500 20px "Instrument Sans", sans-serif';
      ctx.fillText('No completed sessions logged in the last 7 days.', margin + 24, y + 62);
    } else {
      const gap = 14;
      const cols = sessList.length <= 4 ? 1 : sessList.length <= 8 ? 2 : 3;
      const rows = Math.ceil(sessList.length / cols);
      const boxW = (innerW - gap * (cols - 1)) / cols;
      const maxSingleH = isStory ? 260 : 196;
      const boxH = Math.min(
        cols === 1 ? maxSingleH : 999,
        Math.floor((availH - gap * (rows - 1)) / rows)
      );

      sessList.forEach((sess, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const bx = margin + col * (boxW + gap);
        const by = y + row * (boxH + gap);
        const pad = cols === 1 ? 22 : 18;

        ctx.fillStyle = cardBg;
        ctx.strokeStyle = sess.prCount > 0 ? (isLight ? 'rgba(196, 46, 16, 0.35)' : 'rgba(255, 85, 51, 0.35)') : hairline;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 16);
        ctx.fill();
        ctx.stroke();

        // Top meta row: weekday/date left | PR or duration + volume right
        ctx.fillStyle = inkMuted;
        ctx.font = '500 13px "JetBrains Mono", monospace';
        const dateTag = `${sess.weekdayShort ? `${sess.weekdayShort} · ` : ''}${sess.shortDate} · ${sess.durationMinutes}m`;
        ctx.fillText(clipSingleLine(ctx, dateTag, boxW - pad * 2 - 110).text, bx + pad, by + pad + 12);

        ctx.textAlign = 'right';
        if (sess.prCount > 0) {
          ctx.fillStyle = ember;
          ctx.font = '600 13px "JetBrains Mono", monospace';
          ctx.fillText(`${sess.prCount} PR`, bx + boxW - pad, by + pad + 12);
        } else if (sess.primaryMuscleLabel) {
          ctx.fillStyle = inkSecondary;
          ctx.font = '500 12px "JetBrains Mono", monospace';
          ctx.fillText(sess.primaryMuscleLabel, bx + boxW - pad, by + pad + 12);
        }
        ctx.textAlign = 'left';

        // Session Title + Right Volume (when 1-col) or stacked Volume (when multi-col)
        if (cols === 1) {
          ctx.fillStyle = inkPrimary;
          ctx.font = '600 22px "Instrument Sans", sans-serif';
          ctx.fillText(clipSingleLine(ctx, sess.name, boxW - pad * 2 - 220).text, bx + pad, by + pad + 42);

          ctx.textAlign = 'right';
          ctx.fillStyle = inkPrimary;
          ctx.font = '600 20px "JetBrains Mono", monospace';
          ctx.fillText(`${sess.volumeText} · ${sess.workingSets}s`, bx + boxW - pad, by + pad + 42);
          ctx.textAlign = 'left';

          const divY = by + pad + 58;
          ctx.strokeStyle = hairline;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(bx + pad, divY);
          ctx.lineTo(bx + boxW - pad, divY);
          ctx.stroke();

          // Clean 2-col lift table inside the box
          const liftsTop = divY + 18;
          const liftsAvail = Math.max(0, by + boxH - pad - liftsTop + 12);
          const twoColInside = sess.exercises.length > 2 && boxW >= 700;
          const liftColW = twoColInside ? (boxW - pad * 2 - 28) / 2 : boxW - pad * 2;
          const maxRowsPerCol = Math.max(1, Math.floor(liftsAvail / 26));
          const shownLifts = sess.exercises.slice(0, maxRowsPerCol * (twoColInside ? 2 : 1));
          const stepY = Math.min(28, Math.max(22, Math.floor(liftsAvail / Math.ceil(Math.max(1, shownLifts.length) / (twoColInside ? 2 : 1)))));

          shownLifts.forEach((exItem, lIdx) => {
            const cIdx = twoColInside ? (lIdx >= maxRowsPerCol ? 1 : 0) : 0;
            const rIdx = twoColInside ? (lIdx % maxRowsPerCol) : lIdx;
            const lx = bx + pad + cIdx * (liftColW + 28);
            const ly = liftsTop + rIdx * stepY + 12;

            ctx.font = '500 14px "JetBrains Mono", monospace';
            const rightLbl = `${exItem.setsCount}×${exItem.topCompact}`;
            const rw = ctx.measureText(rightLbl).width;

            ctx.fillStyle = inkSecondary;
            ctx.font = '500 15px "Instrument Sans", sans-serif';
            ctx.fillText(clipSingleLine(ctx, exItem.name, Math.max(80, liftColW - rw - 16)).text, lx, ly);

            ctx.textAlign = 'right';
            ctx.fillStyle = exItem.isPR ? ember : inkPrimary;
            ctx.font = '500 14px "JetBrains Mono", monospace';
            ctx.fillText(rightLbl, lx + liftColW, ly);
            ctx.textAlign = 'left';
          });
        } else {
          ctx.fillStyle = inkPrimary;
          ctx.font = `600 ${cols === 2 ? 19 : 16}px "Instrument Sans", sans-serif`;
          ctx.fillText(clipSingleLine(ctx, sess.name, boxW - pad * 2).text, bx + pad, by + pad + 40);

          ctx.fillStyle = inkPrimary;
          ctx.font = `600 ${cols === 2 ? 17 : 15}px "JetBrains Mono", monospace`;
          ctx.fillText(`${sess.volumeText} · ${sess.workingSets} sets`, bx + pad, by + pad + 66);

          const divY = by + pad + 80;
          const liftsAvail = by + boxH - pad - (divY + 12);
          if (liftsAvail >= 24 && sess.exercises.length > 0) {
            ctx.strokeStyle = hairline;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx + pad, divY);
            ctx.lineTo(bx + boxW - pad, divY);
            ctx.stroke();

            const maxExLines = Math.max(1, Math.min(4, Math.floor(liftsAvail / 24)));
            sess.exercises.slice(0, maxExLines).forEach((exItem, lIdx) => {
              const ly = divY + 22 + lIdx * 24;
              ctx.font = '500 13px "JetBrains Mono", monospace';
              const rw = ctx.measureText(exItem.topCompact).width;
              ctx.fillStyle = inkSecondary;
              ctx.font = '500 14px "Instrument Sans", sans-serif';
              ctx.fillText(clipSingleLine(ctx, exItem.name, Math.max(60, boxW - pad * 2 - rw - 12)).text, bx + pad, ly);

              ctx.textAlign = 'right';
              ctx.fillStyle = exItem.isPR ? ember : inkPrimary;
              ctx.font = '500 13px "JetBrains Mono", monospace';
              ctx.fillText(exItem.topCompact, bx + boxW - pad, ly);
              ctx.textAlign = 'left';
            });
          }
        }
      });
    }
  } else {
    // Monthly Recap: Every workout cleanly presented in its own rounded box (engineered for up to 20 workouts/month)
    const sessList = data.sessions;
    ctx.fillStyle = inkMuted;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(`LOGGED WORKOUTS (${sessList.length})`, margin, y);
    if (data.muscleBreakdown.length > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = inkSecondary;
      ctx.fillText(
        data.muscleBreakdown.slice(0, 3).map((m) => `${m.label} ${m.sets}s`).join(' · '),
        W - margin,
        y
      );
      ctx.textAlign = 'left';
    }
    y += 16;

    const availH = Math.max(200, footerY - 34 - y);
    if (sessList.length === 0) {
      ctx.fillStyle = cardBg;
      ctx.strokeStyle = hairline;
      ctx.beginPath();
      ctx.roundRect(margin, y, innerW, 110, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = inkSecondary;
      ctx.font = '500 20px "Instrument Sans", sans-serif';
      ctx.fillText('No completed workouts logged in this period.', margin + 24, y + 62);
    } else {
      const gap = 14;
      const n = sessList.length;
      const cols = n <= 6 ? 2 : n <= 12 ? 3 : n <= 20 ? 4 : (isStory ? 4 : 5);
      const rows = Math.ceil(n / cols);
      const boxW = (innerW - gap * (cols - 1)) / cols;
      const boxH = Math.min(
        cols === 2 && rows <= 2 ? (isStory ? 340 : 280) : 999,
        Math.floor((availH - gap * (rows - 1)) / rows)
      );

      sessList.forEach((sess, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const bx = margin + col * (boxW + gap);
        const by = y + row * (boxH + gap);
        const pad = cols >= 4 ? 16 : 20;

        ctx.fillStyle = cardBg;
        ctx.strokeStyle = sess.prCount > 0 ? (isLight ? 'rgba(196, 46, 16, 0.35)' : 'rgba(255, 85, 51, 0.35)') : hairline;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 14);
        ctx.fill();
        ctx.stroke();

        // Top row: Date left | PR or Duration right
        ctx.fillStyle = inkMuted;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(sess.shortDate || 'LOG', bx + pad, by + pad + 11);

        ctx.textAlign = 'right';
        if (sess.prCount > 0) {
          ctx.fillStyle = ember;
          ctx.font = '600 12px "JetBrains Mono", monospace';
          ctx.fillText(`${sess.prCount} PR`, bx + boxW - pad, by + pad + 11);
        } else {
          ctx.fillStyle = inkMuted;
          ctx.font = '500 12px "JetBrains Mono", monospace';
          ctx.fillText(`${sess.durationMinutes}m`, bx + boxW - pad, by + pad + 11);
        }
        ctx.textAlign = 'left';

        // Workout Name (up to 2 lines cleanly above bottom telemetry anchor)
        const bottomReserve = boxH >= 225 ? 88 : 58;
        const titleTopY = by + pad + 26;
        const titleFontPx = cols >= 4 ? 16 : cols === 3 ? 18 : 20;
        const titleFit = fitLines(
          ctx,
          sess.name,
          boxW - pad * 2,
          titleFontPx,
          14,
          boxH >= 150 ? 2 : 1,
          '600',
          '"Instrument Sans", sans-serif'
        );
        ctx.fillStyle = inkPrimary;
        ctx.font = `600 ${titleFit.px}px "Instrument Sans", sans-serif`;
        titleFit.lines.forEach((line, li) => {
          const ty = titleTopY + Math.round(titleFit.px * 0.85) + li * Math.round(titleFit.px * 1.18);
          if (ty < by + boxH - pad - bottomReserve + 12) {
            ctx.fillText(line, bx + pad, ty);
          }
        });

        // Bottom telemetry block inside box
        const divY = by + boxH - pad - (boxH >= 225 ? 64 : 44);
        ctx.strokeStyle = hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(bx + pad, divY);
        ctx.lineTo(bx + boxW - pad, divY);
        ctx.stroke();

        if (boxH >= 225 && sess.exercises.length > 0) {
          const maxLifts = boxH >= 285 ? Math.min(3, sess.exercises.length) : Math.min(2, sess.exercises.length);
          const listTop = titleTopY + titleFit.lines.length * Math.round(titleFit.px * 1.18) + 14;
          const spaceForLifts = divY - 10 - listTop;
          const actualLifts = Math.max(0, Math.min(maxLifts, Math.floor(spaceForLifts / 22)));
          sess.exercises.slice(0, actualLifts).forEach((exItem, lIdx) => {
            const ly = listTop + 14 + lIdx * 22;
            ctx.fillStyle = inkSecondary;
            ctx.font = '500 13px "Instrument Sans", sans-serif';
            const lineTxt = `${exItem.name} · ${exItem.topCompact}`;
            ctx.fillText(clipSingleLine(ctx, lineTxt, boxW - pad * 2).text, bx + pad, ly);
          });
        } else if (boxH >= 158 && sess.topLiftLabel) {
          const listTop = titleTopY + titleFit.lines.length * Math.round(titleFit.px * 1.18) + 8;
          if (listTop + 16 < divY - 4) {
            ctx.fillStyle = inkMuted;
            ctx.font = '500 12px "Instrument Sans", sans-serif';
            ctx.fillText(clipSingleLine(ctx, sess.topLiftLabel, boxW - pad * 2).text, bx + pad, divY - 10);
          }
        }

        const volY = divY + 24;
        ctx.fillStyle = inkPrimary;
        ctx.font = `600 ${cols >= 4 ? 17 : 19}px "JetBrains Mono", monospace`;
        ctx.fillText(clipSingleLine(ctx, sess.volumeText, boxW - pad * 2).text, bx + pad, volY);

        ctx.fillStyle = inkSecondary;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        const subMeta = `${sess.workingSets}s · ${sess.primaryMuscleLabel || `${sess.durationMinutes}m`}`;
        ctx.fillText(clipSingleLine(ctx, subMeta, boxW - pad * 2).text, bx + pad, volY + 19);

        if (boxH >= 225 && sess.topLiftLabel) {
          ctx.fillStyle = inkMuted;
          ctx.font = '500 12px "Instrument Sans", sans-serif';
          ctx.fillText(clipSingleLine(ctx, sess.topLiftLabel, boxW - pad * 2).text, bx + pad, volY + 37);
        }
      });
    }
  }

  // Quiet Brand Footer
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margin, footerY - 22);
  ctx.lineTo(W - margin, footerY - 22);
  ctx.stroke();

  ctx.fillStyle = inkMuted;
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText('HAKI · STRENGTH LOG', margin, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = inkMuted;
  ctx.fillText('LOCAL TRAINING VAULT', W - margin, footerY);
  ctx.textAlign = 'left';

  ctx.restore();
}
