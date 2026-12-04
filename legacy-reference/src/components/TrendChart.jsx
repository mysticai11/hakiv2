import React, { useState, useRef } from 'react';
import { getNiceScale } from '../data/analytics.js';
import { formatChartDate } from '../data/formatters.js';
import RollingNumber from './RollingNumber.jsx';

/**
 * Editorial Minimalist Trend Chart
 * Plots true chronological date positions with touch scrubbing, clean 1-2-5 Y-ticks, and formatted date labels.
 */
export default function TrendChart({
  points = [],
  unitLabel = 'kg',
  height = 172,
  showAverage = false,
  avgLabel = '7-day avg',
  yDecimals = null,
  scrubOnly = false,
  xMode = 'date', // 'date' | 'sequential'
}) {
  const svgRef = useRef(null);
  const [hoverIdx, setHoverIdx] = useState(null);

  const ordered = [...(Array.isArray(points) ? points : [])]
    .filter(p => p && Number.isFinite(Number(p.value)))
    .sort((a, b) => {
      const cmp = (a.dateKey || '').localeCompare(b.dateKey || '');
      if (cmp !== 0) return cmp;
      return (Number(a.seq) || 0) - (Number(b.seq) || 0);
    });

  if (ordered.length < 2) {
    const singleVal = ordered.length === 1 ? Number(ordered[0].value) : null;
    const singleDecimals = yDecimals != null ? yDecimals : (singleVal != null && Math.abs(singleVal) >= 100 ? 0 : 1);
    const singleText = singleVal != null
      ? `${singleDecimals === 0 ? Math.round(singleVal).toLocaleString() : singleVal.toFixed(singleDecimals)} ${unitLabel} · 1 entry logged`
      : 'No entries logged yet';

    return (
      <div
        className="w-full rounded-md ui-well border border-line px-4 flex flex-col items-center justify-center relative overflow-hidden"
        style={{ height }}
      >
        <svg
          viewBox="0 0 340 120"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <line x1="16" y1="28" x2="324" y2="28" stroke="var(--chart-grid)" strokeDasharray="3 4" strokeWidth="1" />
          <line x1="16" y1="60" x2="324" y2="60" stroke="var(--chart-grid)" strokeDasharray="3 4" strokeWidth="1" />
          <line x1="16" y1="92" x2="324" y2="92" stroke="var(--chart-grid)" strokeDasharray="3 4" strokeWidth="1" />
          {ordered.length === 1 && (
            <circle cx="170" cy="60" r="3.5" fill="var(--ember)" />
          )}
        </svg>
        <div className="relative z-10 text-center space-y-1">
          <p className="text-meta font-medium text-text-2">{singleText}</p>
          <p className="text-caption text-text-3">Log 2 entries to plot trend</p>
        </div>
      </div>
    );
  }

  const values = ordered.map(p => Number(p.value));
  const avgValues = showAverage ? ordered.map(p => (p.avg != null ? Number(p.avg) : Number(p.value))) : [];
  const allVals = [...values, ...avgValues];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const nice = getNiceScale(rawMin, rawMax, 3);
  const minVal = nice.min;
  const maxVal = nice.max;
  const valSpan = Math.max(0.5, maxVal - minVal);

  const parseMs = (dk) => {
    const t = Date.parse(`${dk}T12:00:00`);
    return Number.isFinite(t) ? t : null;
  };
  const times = ordered.map(p => parseMs(p.dateKey));
  const validTimes = times.every(t => t !== null);
  const tMin = validTimes ? Math.min(...times) : 0;
  const tMax = validTimes ? Math.max(...times) : ordered.length - 1;
  const tSpan = tMax - tMin;

  const W = 340;
  const H = height;
  const padL = 48;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const toCoord = (val, i) => {
    const xRatio = xMode === 'sequential'
      ? (ordered.length > 1 ? i / (ordered.length - 1) : 0.5)
      : (tSpan > 0 && validTimes
        ? (times[i] - tMin) / tSpan
        : i / Math.max(1, ordered.length - 1));
    const x = padL + xRatio * innerW;
    const y = padT + innerH - ((val - minVal) / valSpan) * innerH;
    return { x, y };
  };

  const coords = ordered.map((pt, i) => ({
    ...pt,
    ...toCoord(Number(pt.value), i),
    avgCoord: showAverage ? toCoord(pt.avg != null ? Number(pt.avg) : Number(pt.value), i) : null,
  }));

  const toLinearPath = (pts) => {
    if (pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  };

  const toSmoothPath = (pts) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const midX = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  // Never apply curve smoothing under 4 data points
  const useStraightSegments = coords.length < 4;
  const isTwoPoint = coords.length === 2;
  const pathD = useStraightSegments ? toLinearPath(coords) : toSmoothPath(coords);
  const avgCoords = showAverage ? coords.map(c => c.avgCoord) : [];
  const avgPathD = showAverage
    ? (useStraightSegments ? toLinearPath(avgCoords) : toSmoothPath(avgCoords))
    : '';

  const minObserved = Math.min(...values);
  const maxObserved = Math.max(...values);
  const firstDateLabel = formatChartDate(ordered[0].dateKey);
  const lastDateLabel = formatChartDate(ordered[ordered.length - 1].dateKey);
  const rightAxisLabel = firstDateLabel === lastDateLabel
    ? `${ordered.length} entries`
    : lastDateLabel;

  const delta = values[values.length - 1] - values[0];
  const activeIdx = hoverIdx != null && hoverIdx >= 0 && hoverIdx < coords.length ? hoverIdx : coords.length - 1;
  const activePt = coords[activeIdx];
  const decimals = yDecimals != null ? yDecimals : (maxVal >= 100 ? 0 : 1);
  const fmtVal = (v) => (decimals === 0 ? Math.round(v).toLocaleString() : Number(v).toFixed(decimals));
  const fmtTick = (v) => {
    if (decimals === 0 && Math.abs(v) >= 1000) {
      const k = v / 1000;
      return `${Number.isInteger(k) ? k : Number(k.toFixed(1))}k`;
    }
    return fmtVal(v);
  };

  const handleScrub = (clientX) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    let nearestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = i;
      }
    }
    setHoverIdx(nearestIdx);
  };

  return (
    <div className="space-y-2.5 select-none">
      {/* Live Scrubbing Readout */}
      {(!scrubOnly || hoverIdx !== null) && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-baseline gap-2">
            <span className="text-h3 font-clock font-medium text-text-1 inline-flex items-baseline">
              <RollingNumber value={fmtVal(activePt.value)} durationMs={160} />
              <span className="text-caption font-medium text-text-2 ml-1">{unitLabel}</span>
            </span>
            <span className="text-caption text-text-3 inline-flex items-center gap-1.5">
              {hoverIdx !== null && <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" />}
              <span>{formatChartDate(activePt.dateKey)}</span>
            </span>
          </div>
          <div className="flex items-center gap-2 font-tabular text-caption">
            {showAverage && activePt.avg != null && (
              <span className="px-2.5 py-0.5 rounded-full bg-surface-2 text-text-2 font-medium">
                {avgLabel} {Number(activePt.avg).toFixed(1)}
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full bg-surface-2 font-medium text-text-1">
              {delta > 0 ? '+' : ''}{fmtVal(delta)} {unitLabel}
            </span>
          </div>
        </div>
      )}

      {/* Recessed Plot Surface (1px lines, 6% grid, markers on all points, no gradients) */}
      <div data-no-tab-swipe="true" className="rounded-md bg-surface-well border border-line px-2 pt-2 pb-1.5 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full block touch-pan-y cursor-crosshair"
          style={{ height }}
          onPointerDown={(e) => handleScrub(e.clientX)}
          onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'mouse') handleScrub(e.clientX); }}
          onPointerLeave={() => setHoverIdx(null)}
        >
          {nice.ticks.map((tickVal, ti) => {
            const yPos = padT + innerH - ((tickVal - minVal) / valSpan) * innerH;
            return (
              <g key={ti}>
                <line
                  x1={padL}
                  y1={yPos}
                  x2={W - padR}
                  y2={yPos}
                  stroke="var(--chart-grid)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={yPos + 4}
                  textAnchor="end"
                  fill="var(--text-tertiary)"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                >
                  {fmtTick(tickVal)}
                </text>
              </g>
            );
          })}

          {showAverage && avgPathD && (
            <path
              d={avgPathD}
              fill="none"
              stroke="var(--text-secondary)"
              strokeWidth="1"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
          )}

          <path
            d={pathD}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1"
            strokeDasharray={isTwoPoint ? '4 4' : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <line
            x1={activePt.x}
            y1={padT}
            x2={activePt.x}
            y2={padT + innerH}
            stroke={hoverIdx !== null ? 'var(--ember-border)' : 'var(--hairline-strong)'}
            strokeWidth="1"
            strokeDasharray="2 2"
          />

          {hoverIdx !== null && (
            <line
              x1={padL}
              y1={activePt.y}
              x2={activePt.x}
              y2={activePt.y}
              stroke="var(--chart-grid)"
              strokeDasharray="2 3"
              strokeWidth="1"
            />
          )}

          {coords.map((c, i) => (
            <circle
              key={i}
              cx={c.x}
              cy={c.y}
              r={i === activeIdx ? 3.5 : 2.2}
              fill={i === activeIdx ? 'var(--ember)' : 'var(--surface-1)'}
              stroke={i === activeIdx ? 'var(--ember)' : 'var(--primary)'}
              strokeWidth="1"
            />
          ))}

          <text
            x={padL}
            y={H - 6}
            textAnchor="start"
            fill="var(--text-tertiary)"
            fontSize="12"
            fontFamily="var(--font-sans)"
          >
            {firstDateLabel}
          </text>
          <text
            x={W - padR}
            y={H - 6}
            textAnchor="end"
            fill="var(--text-tertiary)"
            fontSize="12"
            fontFamily="var(--font-sans)"
          >
            {rightAxisLabel}
          </text>
        </svg>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1.5 mt-1 border-t border-line text-caption font-clock text-text-3">
          <span className="whitespace-nowrap">
            Low <span className="text-text-2 font-semibold">{fmtVal(minObserved)}</span>
            {' · '}
            High <span className="text-text-2 font-semibold">{fmtVal(maxObserved)}</span> {unitLabel}
          </span>
          {showAverage ? (
            <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="w-2.5 h-0.5 bg-primary inline-block rounded-full" />
                <span>Value</span>
              </span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="w-2.5 border-t border-dashed border-text-2 inline-block" />
                <span>{avgLabel}</span>
              </span>
            </span>
          ) : (
            <span className="whitespace-nowrap">{hoverIdx !== null ? 'Scrubbing' : 'Drag to inspect'}</span>
          )}
        </div>
      </div>
    </div>
  );
}
