/**
 * HAKI Locked Identity Configuration (`Instrument` + Borderless Restraint)
 * All color literals live exclusively in src/tokens.css.
 */

export const SKIN_IDS = ['instrument'];

export const SKINS = {
  instrument: {
    id: 'instrument',
    code: 'A',
    name: 'Instrument',
    subtitle: 'OKLCH cool-graphite surfaces, off-white ink, single orange accent',
    fonts: {
      display: 'Instrument Sans (OFL-1.1)',
      body: 'Instrument Sans (OFL-1.1)',
      numeral: 'JetBrains Mono (OFL-1.1)',
    },
    radii: { sm: '8px', md: '12px', lg: '16px', sheet: '26px', full: '9999px' },
    iconStroke: 1.5,
    motion: {
      tapMs: 65,
      fastMs: 85,
      baseMs: 140,
      slowMs: 220,
      spring: { type: 'spring', stiffness: 540, damping: 40, mass: 0.9 },
    },
    contrast: {
      darkPrimaryOnSurface: '15.8:1 (text-1 on s1)',
      darkSecondaryOnSurface: '8.7:1 (text-2 on s1)',
      lightPrimaryOnSurface: '17.2:1 (text-1 on s1)',
      lightSecondaryOnSurface: '7.8:1 (text-2 on s1)',
    },
    signatures: [
      'OKLCH cool-graphite surfaces with 7% hairlines & inset top catchlight',
      '1.5px Lucide stroke, single orange accent for primary actions & active states',
    ],
  },
};

export function getSkinConfig() {
  return SKINS.instrument;
}

export function applySkinAttribute() {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.skin = 'instrument';
  }
  return 'instrument';
}
