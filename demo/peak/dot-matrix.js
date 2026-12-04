/**
 * PEAK Dot-Matrix Renderer
 * ─────────────────────────────────────────────────────────────────────────────
 * Implements DotText, DotNumber, DotLabel as genuine circular-dot rendering.
 * Uses a 5×7 bitmap glyph table (5 columns × 7 rows).
 * Renders to <canvas> context or returns SVG strings.
 *
 * Public API:
 *   renderDotText(ctx, text, x, y, sizeKey, opts)  → { width, height }
 *   dotTextSVG(text, sizeKey, opts)                → SVG string
 *   measureDotText(text, sizeKey)                  → { width, height }
 *   renderDotRing(ctx, cx, cy, radius, progress, opts)
 *   DotCanvas(el, width, height)                   → canvas helper
 */

import { T } from './tokens.js';

// ── 5×7 Glyph Bitmaps ─────────────────────────────────────────────────────────
// Each glyph = array of 7 rows, each row = 5-bit integer (MSB = left col)
// bit 1 = dot ON, bit 0 = dot OFF

const G = (() => {
  const _ = 0;
  const def = (rows) => rows; // identity, just for clarity

  return {
    ' ': def([0,0,0,0,0,0,0]),
    '!': def([0b00100,0b00100,0b00100,0b00100,0b00100,0b00000,0b00100]),
    '"': def([0b01010,0b01010,0b00000,0b00000,0b00000,0b00000,0b00000]),
    '#': def([0b01010,0b01010,0b11111,0b01010,0b11111,0b01010,0b01010]),
    '%': def([0b11000,0b11001,0b00010,0b00100,0b01000,0b10011,0b00011]),
    '+': def([0b00000,0b00100,0b00100,0b11111,0b00100,0b00100,0b00000]),
    '-': def([0b00000,0b00000,0b00000,0b11111,0b00000,0b00000,0b00000]),
    '.': def([0b00000,0b00000,0b00000,0b00000,0b00000,0b00000,0b00100]),
    ',': def([0b00000,0b00000,0b00000,0b00000,0b00100,0b00100,0b01000]),
    ':': def([0b00000,0b00100,0b00000,0b00000,0b00000,0b00100,0b00000]),
    '/': def([0b00001,0b00010,0b00100,0b00100,0b01000,0b10000,0b00000]),
    '\\':def([0b10000,0b01000,0b00100,0b00100,0b00010,0b00001,0b00000]),
    '(': def([0b00010,0b00100,0b01000,0b01000,0b01000,0b00100,0b00010]),
    ')': def([0b01000,0b00100,0b00010,0b00010,0b00010,0b00100,0b01000]),
    '<': def([0b00001,0b00010,0b00100,0b01000,0b00100,0b00010,0b00001]),
    '>': def([0b10000,0b01000,0b00100,0b00010,0b00100,0b01000,0b10000]),
    '=': def([0b00000,0b00000,0b11111,0b00000,0b11111,0b00000,0b00000]),
    '?': def([0b01110,0b10001,0b00001,0b00110,0b00100,0b00000,0b00100]),
    '~': def([0b00000,0b00000,0b01000,0b10101,0b00010,0b00000,0b00000]),
    '·': def([0b00000,0b00000,0b00000,0b00100,0b00000,0b00000,0b00000]),
    '→': def([0b00000,0b00100,0b00010,0b11111,0b00010,0b00100,0b00000]),
    '↑': def([0b00100,0b01110,0b10101,0b00100,0b00100,0b00100,0b00000]),
    '↓': def([0b00000,0b00100,0b00100,0b00100,0b10101,0b01110,0b00100]),
    '▲': def([0b00000,0b00100,0b01110,0b01110,0b11111,0b11111,0b00000]),
    '▼': def([0b00000,0b11111,0b11111,0b01110,0b01110,0b00100,0b00000]),
    '*': def([0b10101,0b01110,0b11111,0b01110,0b10101,0b00000,0b00000]),
    '_': def([0b00000,0b00000,0b00000,0b00000,0b00000,0b00000,0b11111]),

    // Numbers
    '0': def([0b01110,0b10001,0b10011,0b10101,0b11001,0b10001,0b01110]),
    '1': def([0b00100,0b01100,0b00100,0b00100,0b00100,0b00100,0b01110]),
    '2': def([0b01110,0b10001,0b00001,0b00110,0b01000,0b10000,0b11111]),
    '3': def([0b11111,0b00001,0b00010,0b00110,0b00001,0b10001,0b01110]),
    '4': def([0b00010,0b00110,0b01010,0b10010,0b11111,0b00010,0b00010]),
    '5': def([0b11111,0b10000,0b11110,0b00001,0b00001,0b10001,0b01110]),
    '6': def([0b00110,0b01000,0b10000,0b11110,0b10001,0b10001,0b01110]),
    '7': def([0b11111,0b00001,0b00010,0b00100,0b01000,0b01000,0b01000]),
    '8': def([0b01110,0b10001,0b10001,0b01110,0b10001,0b10001,0b01110]),
    '9': def([0b01110,0b10001,0b10001,0b01111,0b00001,0b00010,0b01100]),

    // Uppercase A–Z
    'A': def([0b01110,0b10001,0b10001,0b11111,0b10001,0b10001,0b10001]),
    'B': def([0b11110,0b10001,0b10001,0b11110,0b10001,0b10001,0b11110]),
    'C': def([0b01110,0b10001,0b10000,0b10000,0b10000,0b10001,0b01110]),
    'D': def([0b11110,0b10001,0b10001,0b10001,0b10001,0b10001,0b11110]),
    'E': def([0b11111,0b10000,0b10000,0b11110,0b10000,0b10000,0b11111]),
    'F': def([0b11111,0b10000,0b10000,0b11110,0b10000,0b10000,0b10000]),
    'G': def([0b01110,0b10001,0b10000,0b10111,0b10001,0b10001,0b01110]),
    'H': def([0b10001,0b10001,0b10001,0b11111,0b10001,0b10001,0b10001]),
    'I': def([0b01110,0b00100,0b00100,0b00100,0b00100,0b00100,0b01110]),
    'J': def([0b00111,0b00010,0b00010,0b00010,0b00010,0b10010,0b01100]),
    'K': def([0b10001,0b10010,0b10100,0b11000,0b10100,0b10010,0b10001]),
    'L': def([0b10000,0b10000,0b10000,0b10000,0b10000,0b10000,0b11111]),
    'M': def([0b10001,0b11011,0b10101,0b10101,0b10001,0b10001,0b10001]),
    'N': def([0b10001,0b11001,0b10101,0b10011,0b10001,0b10001,0b10001]),
    'O': def([0b01110,0b10001,0b10001,0b10001,0b10001,0b10001,0b01110]),
    'P': def([0b11110,0b10001,0b10001,0b11110,0b10000,0b10000,0b10000]),
    'Q': def([0b01110,0b10001,0b10001,0b10001,0b10101,0b10010,0b01101]),
    'R': def([0b11110,0b10001,0b10001,0b11110,0b10100,0b10010,0b10001]),
    'S': def([0b01111,0b10000,0b10000,0b01110,0b00001,0b00001,0b11110]),
    'T': def([0b11111,0b00100,0b00100,0b00100,0b00100,0b00100,0b00100]),
    'U': def([0b10001,0b10001,0b10001,0b10001,0b10001,0b10001,0b01110]),
    'V': def([0b10001,0b10001,0b10001,0b10001,0b10001,0b01010,0b00100]),
    'W': def([0b10001,0b10001,0b10001,0b10101,0b10101,0b11011,0b10001]),
    'X': def([0b10001,0b10001,0b01010,0b00100,0b01010,0b10001,0b10001]),
    'Y': def([0b10001,0b10001,0b01010,0b00100,0b00100,0b00100,0b00100]),
    'Z': def([0b11111,0b00001,0b00010,0b00100,0b01000,0b10000,0b11111]),

    // Lowercase a–z
    'a': def([0b00000,0b00000,0b01110,0b00001,0b01111,0b10001,0b01111]),
    'b': def([0b10000,0b10000,0b10110,0b11001,0b10001,0b10001,0b11110]),
    'c': def([0b00000,0b00000,0b01110,0b10000,0b10000,0b10001,0b01110]),
    'd': def([0b00001,0b00001,0b01101,0b10011,0b10001,0b10001,0b01111]),
    'e': def([0b00000,0b00000,0b01110,0b10001,0b11111,0b10000,0b01110]),
    'f': def([0b00110,0b01000,0b01000,0b11110,0b01000,0b01000,0b01000]),
    'g': def([0b00000,0b01111,0b10001,0b10001,0b01111,0b00001,0b01110]),
    'h': def([0b10000,0b10000,0b10110,0b11001,0b10001,0b10001,0b10001]),
    'i': def([0b00100,0b00000,0b01100,0b00100,0b00100,0b00100,0b01110]),
    'j': def([0b00010,0b00000,0b00110,0b00010,0b00010,0b10010,0b01100]),
    'k': def([0b10000,0b10000,0b10010,0b10100,0b11000,0b10100,0b10010]),  // fixed
    'l': def([0b01100,0b00100,0b00100,0b00100,0b00100,0b00100,0b01110]),
    'm': def([0b00000,0b00000,0b11010,0b10101,0b10101,0b10001,0b10001]),
    'n': def([0b00000,0b00000,0b10110,0b11001,0b10001,0b10001,0b10001]),
    'o': def([0b00000,0b00000,0b01110,0b10001,0b10001,0b10001,0b01110]),
    'p': def([0b00000,0b11110,0b10001,0b10001,0b11110,0b10000,0b10000]),
    'q': def([0b00000,0b01111,0b10001,0b10001,0b01111,0b00001,0b00001]),
    'r': def([0b00000,0b00000,0b10110,0b11001,0b10000,0b10000,0b10000]),
    's': def([0b00000,0b00000,0b01110,0b10000,0b01110,0b00001,0b11110]),
    't': def([0b01000,0b01000,0b11110,0b01000,0b01000,0b01001,0b00110]),
    'u': def([0b00000,0b00000,0b10001,0b10001,0b10001,0b10011,0b01101]),
    'v': def([0b00000,0b00000,0b10001,0b10001,0b10001,0b01010,0b00100]),
    'w': def([0b00000,0b00000,0b10001,0b10001,0b10101,0b10101,0b01010]),
    'x': def([0b00000,0b00000,0b10001,0b01010,0b00100,0b01010,0b10001]),
    'y': def([0b00000,0b10001,0b10001,0b01111,0b00001,0b00001,0b01110]),
    'z': def([0b00000,0b00000,0b11111,0b00010,0b00100,0b01000,0b11111]),
  };
})();

// Fallback glyph for unsupported chars
const GLYPH_UNKNOWN = [0b01010,0b10101,0b01010,0b10101,0b01010,0b10101,0b01010];

function getGlyph(ch) {
  return G[ch] || GLYPH_UNKNOWN;
}

// ── Measurement ───────────────────────────────────────────────────────────────

/**
 * Returns { width, height } in px for rendering text at the given dot size.
 * @param {string} text
 * @param {string} sizeKey  'XS'|'SM'|'MD'|'LG'|'XL'|'XXL'
 */
export function measureDotText(text, sizeKey = 'MD') {
  const sz = T.DOT[sizeKey];
  if (!sz) throw new Error(`Unknown dot size: ${sizeKey}`);
  const { pitch, charGap } = sz;
  const cols = 5; // glyph width in dots
  const rows = 7; // glyph height in dots

  const charWidth  = cols * pitch;
  const totalWidth = text.length * (charWidth + charGap) - charGap;
  const height     = rows * pitch;

  return { width: Math.max(0, totalWidth), height };
}

// ── Canvas Renderer ───────────────────────────────────────────────────────────

/**
 * Render dot-matrix text onto a 2D canvas context.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x       top-left x
 * @param {number} y       top-left y
 * @param {string} sizeKey 'XS'|'SM'|'MD'|'LG'|'XL'|'XXL'
 * @param {object} opts
 *   color      {string}  fill colour for ON dots   (default T.DOT_ON)
 *   bgColor    {string|null} fill for OFF dots      (default null = skip)
 *   glow       {boolean} orange glow behind ON dots (default false)
 *   glowColor  {string}  glow fill                  (default T.ACCENT_GLOW)
 *   glowBlur   {number}  shadowBlur px              (default 8)
 *   letterSpacing {number} extra px between chars   (default 0)
 * @returns {{ width: number, height: number }}
 */
export function renderDotText(ctx, text, x, y, sizeKey = 'MD', opts = {}) {
  const sz = T.DOT[sizeKey];
  if (!sz) return { width: 0, height: 0 };
  const { r, pitch, charGap } = sz;

  const color      = opts.color      ?? T.DOT_ON;
  const bgColor    = opts.bgColor    ?? null;
  const glow       = opts.glow       ?? false;
  const glowColor  = opts.glowColor  ?? 'rgba(255,106,0,0.6)';
  // Much finer, crisp glow radius (Task 1: never blurry!)
  const glowBlur   = opts.glowBlur   ?? Math.max(2, Math.min(r * 1.5, 4.5));
  const extraGap   = opts.letterSpacing ?? 0;

  const cols = 5;
  const rows = 7;
  const charWidth = cols * pitch;
  const stepX     = charWidth + charGap + extraGap;

  ctx.save();

  // If glow is enabled, do a subtle tight glow pass
  if (glow) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur  = glowBlur;
  }

  let curX = x;
  for (const ch of text) {
    const glyph = getGlyph(ch);
    for (let row = 0; row < rows; row++) {
      const bits = glyph[row] ?? 0;
      for (let col = 0; col < cols; col++) {
        const on = (bits >> (4 - col)) & 1;
        const cx = curX + col * pitch + r;
        const cy = y    + row * pitch + r;

        if (on) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        } else if (bgColor) {
          // Off dots don't glow
          ctx.save();
          ctx.shadowBlur = 0;
          ctx.shadowColor = 'transparent';
          ctx.fillStyle = bgColor;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    curX += stepX;
  }

  // Draw second pass for core sharpness if glowing
  if (glow) {
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    curX = x;
    for (const ch of text) {
      const glyph = getGlyph(ch);
      for (let row = 0; row < rows; row++) {
        const bits = glyph[row] ?? 0;
        for (let col = 0; col < cols; col++) {
          const on = (bits >> (4 - col)) & 1;
          if (on) {
            const cx = curX + col * pitch + r;
            const cy = y    + row * pitch + r;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      curX += stepX;
    }
  }

  ctx.restore();

  const { width, height } = measureDotText(text, sizeKey);
  return { width, height };
}

// ── SVG Renderer ──────────────────────────────────────────────────────────────

/**
 * Returns an SVG string for inline embedding.
 * @param {string} text
 * @param {string} sizeKey
 * @param {object} opts  same as renderDotText opts
 */
export function dotTextSVG(text, sizeKey = 'MD', opts = {}) {
  const sz = T.DOT[sizeKey];
  if (!sz) return '';
  const { r, pitch, charGap } = sz;

  const color     = opts.color    ?? T.DOT_ON;
  const bgColor   = opts.bgColor  ?? null;
  const glow      = opts.glow     ?? false;
  const filterUrl = opts.filterUrl ?? 'url(#neon-glow)';
  const extraGap  = opts.letterSpacing ?? 0;

  const cols     = 5;
  const rows     = 7;
  const charWidth = cols * pitch;
  const stepX    = charWidth + charGap + extraGap;
  const { width, height } = measureDotText(text, sizeKey);

  let bgCircles = '';
  let fgCircles = '';
  let curX = 0;

  for (const ch of text) {
    const glyph = getGlyph(ch);
    for (let row = 0; row < rows; row++) {
      const bits = glyph[row] ?? 0;
      for (let col = 0; col < cols; col++) {
        const on = (bits >> (4 - col)) & 1;
        const cx = curX + col * pitch + r;
        const cy = row * pitch + r;

        if (on) {
          fgCircles += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${color}"/>`;
        } else if (bgColor) {
          bgCircles += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${bgColor}" opacity="0.6"/>`;
        }
      }
    }
    curX += stepX;
  }

  const defs = glow && !opts.skipDefs ? `
    <defs>
      <filter id="neon-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur1" />
        <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur2" />
        <feMerge>
          <feMergeNode in="blur2" />
          <feMergeNode in="blur1" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>` : '';

  const fgLayer = glow ? `<g filter="${filterUrl}">${fgCircles}</g><g>${fgCircles}</g>` : `<g>${fgCircles}</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="overflow:visible;">${defs}<g>${bgCircles}</g>${fgLayer}</svg>`;
}

// ── Dot Progress Ring ─────────────────────────────────────────────────────────

/**
 * Draw a ring of dots around a circle, filled to progress fraction.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx       centre x
 * @param {number} cy       centre y
 * @param {number} radius   ring radius (to dot centres)
 * @param {number} progress 0.0 – 1.0
 * @param {object} opts
 *   dotR      {number} dot radius              (default 4)
 *   count     {number} total dots in ring      (default 60)
 *   startAngle{number} start angle in radians  (default -π/2 = top)
 *   colorOn   {string} filled dot colour       (default T.ACCENT)
 *   colorOff  {string} unfilled dot colour     (default T.DOT_BG)
 *   glow      {boolean}                        (default true)
 */
export function renderDotRing(ctx, cx, cy, radius, progress = 0, opts = {}) {
  const dotR      = opts.dotR      ?? 4;
  const count     = opts.count     ?? 60;
  const start     = opts.startAngle ?? -Math.PI / 2;
  const colorOn   = opts.colorOn   ?? T.ACCENT;
  const colorOff  = opts.colorOff  ?? T.DOT_BG;
  const glow      = opts.glow      ?? true;
  const glowColor = opts.glowColor ?? T.ACCENT_GLOW;

  const filled = Math.round(progress * count);

  ctx.save();
  for (let i = 0; i < count; i++) {
    const angle = start + (i / count) * Math.PI * 2;
    const dx    = cx + Math.cos(angle) * radius;
    const dy    = cy + Math.sin(angle) * radius;
    const on    = i < filled;

    ctx.beginPath();
    ctx.arc(dx, dy, dotR, 0, Math.PI * 2);

    if (on && glow) {
      ctx.save();
      ctx.shadowColor = glowColor;
      ctx.shadowBlur  = dotR * 2.5;
      ctx.fillStyle   = colorOn;
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = on ? colorOn : colorOff;
      ctx.fill();
    }
  }
  ctx.restore();
}

// ── DotCanvas helper ──────────────────────────────────────────────────────────

/**
 * Creates (or reuses) a canvas element and returns a drawing context wrapper.
 * @param {HTMLCanvasElement} el
 * @param {number} w
 * @param {number} h
 * @param {number} [dpr]  device pixel ratio (default window.devicePixelRatio)
 */
export function DotCanvas(el, w, h, dpr) {
  dpr = dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  el.width  = w * dpr;
  el.height = h * dpr;
  el.style.width  = w + 'px';
  el.style.height = h + 'px';
  const ctx = el.getContext('2d');
  ctx.scale(dpr, dpr);

  return {
    ctx,
    clear() {
      ctx.clearRect(0, 0, w, h);
    },
    fill(color = T.BG) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
    },
    text(text, x, y, size, opts)  { return renderDotText(ctx, text, x, y, size, opts); },
    ring(cx, cy, radius, prog, opts) { renderDotRing(ctx, cx, cy, radius, prog, opts); },
  };
}

