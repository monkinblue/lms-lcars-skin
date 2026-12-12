import type { LcarsTheme } from '@/lms/types';

export interface LcarsThemeColors {
  peach: string;
  gold: string;
  orange: string;
  lavender: string;
  periwinkle: string;
  cyan: string;
  almond: string;
  red: string;
  ink: string;
  panel: string;
  border: string;
  muted: string;
}

export const LCARS_PALETTES: Record<LcarsTheme, LcarsThemeColors> = {
  tng: {
    peach: '#FF9966',
    gold: '#FFCC66',
    orange: '#FF9900',
    lavender: '#CC99CC',
    periwinkle: '#9999FF',
    cyan: '#66CCFF',
    almond: '#FFCC99',
    red: '#EE5555',
    ink: '#050508',
    panel: '#080B12',
    border: '#263144',
    muted: '#A9B8CE',
  },
  sovereign: {
    peach: '#7799DD',
    gold: '#FFCC66',
    orange: '#5588CC',
    lavender: '#99AADD',
    periwinkle: '#5577BB',
    cyan: '#88DDFF',
    almond: '#CCE0FF',
    red: '#EE5555',
    ink: '#050508',
    panel: '#070B14',
    border: '#24334C',
    muted: '#A9B8CE',
  },
  redalert: {
    peach: '#EE4444',
    gold: '#FF9944',
    orange: '#CC2222',
    lavender: '#DD6666',
    periwinkle: '#BB3333',
    cyan: '#FFBB66',
    almond: '#FFCCBB',
    red: '#FF3333',
    ink: '#050508',
    panel: '#100709',
    border: '#47232A',
    muted: '#D2B2B7',
  },
};

export function getLcarsPalette(theme: LcarsTheme): LcarsThemeColors {
  return LCARS_PALETTES[theme] ?? LCARS_PALETTES.tng;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
