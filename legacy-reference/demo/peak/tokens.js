/**
 * PEAK Design System — Centralized Design Tokens
 * All colours, spacing, dot-matrix sizing in one place.
 * Import from any PEAK module; never hardcode these values.
 */

export const T = {
  // ── Colour ────────────────────────────────────────────────────────────────
  BG:        '#09090B',
  SURFACE:   '#121212',
  SURFACE_2: '#18181B',
  SURFACE_3: '#27272A',
  BORDER:    '#27272A',
  BORDER_2:  '#3F3F46',

  ACCENT:    '#FF6A00',
  ACCENT_RAW:'255, 106, 0',
  ACCENT_DIM:'#D95A00',
  ACCENT_GLOW: 'rgba(255, 106, 0, 0.45)',

  TEXT:      '#FFFFFF',
  TEXT_2:    '#A1A1AA',
  TEXT_3:    '#52525B',
  TEXT_OK:   '#22C55E',
  TEXT_WARN: '#F59E0B',
  TEXT_ERR:  '#EF4444',

  DOT_BG:    '#1A1A1E',   // unfilled dot cells
  DOT_ON:    '#FFFFFF',   // lit dot (white)
  DOT_ACC:   '#FF6A00',   // lit dot (orange accent)

  // ── Dot-Matrix Sizes ──────────────────────────────────────────────────────
  DOT: {
    XS:  { r: 1.1, pitch: 3.2, charGap: 3.2 },
    SM:  { r: 1.5, pitch: 4.6, charGap: 4.2 },
    MD:  { r: 2.0, pitch: 6.0, charGap: 5.5 },
    LG:  { r: 3.0, pitch: 8.8, charGap: 8.0 },
    XL:  { r: 4.0, pitch: 12.0, charGap: 11.0 },
    XXL: { r: 5.8, pitch: 17.0, charGap: 16.0 },
  },

  // ── Spacing ───────────────────────────────────────────────────────────────
  RADIUS:    12,
  RADIUS_LG: 16,
  PAD:       16,
  PAD_LG:    20,
  GAP:       12,

  // ── Typography ───────────────────────────────────────────────────────────
  FONT_MONO: "'JetBrains Mono', 'IBM Plex Mono', 'SF Mono', monospace",
  FONT_UI:   "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

