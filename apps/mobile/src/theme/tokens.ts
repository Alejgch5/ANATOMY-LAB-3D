/**
 * Tokens de diseño de la app: los mismos colores semánticos que la web (docs/DESIGN_SYSTEM.md),
 * con el contraste AA ya comprobado allí. Los componentes usan solo estos tokens.
 */

export type ColorScheme = 'light' | 'dark';

export interface Palette {
  surface: string;
  surfaceMuted: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  fg: string;
  fgMuted: string;
  brand: string;
  brandStrong: string;
  brandFg: string;
  accent: string;
  success: string;
  danger: string;
  warning: string;
  ring: string;
  /** Fondo del visor 3D (igual en los dos temas). */
  viewer: string;
}

export const PALETTES: Readonly<Record<ColorScheme, Palette>> = {
  light: {
    surface: '#ffffff',
    surfaceMuted: '#f3f6fa',
    surfaceRaised: '#ffffff',
    border: '#d8e1ec',
    borderStrong: '#7b8aa0',
    fg: '#0f172a',
    fgMuted: '#475569',
    brand: '#0f766e',
    brandStrong: '#115e59',
    brandFg: '#ffffff',
    accent: '#be123c',
    success: '#166534',
    danger: '#b91c1c',
    warning: '#92400e',
    ring: '#0d9488',
    viewer: '#0b1220',
  },
  dark: {
    surface: '#0b1220',
    surfaceMuted: '#0f182a',
    surfaceRaised: '#131e33',
    border: '#243252',
    borderStrong: '#64748b',
    fg: '#e6edf7',
    fgMuted: '#9fb0c8',
    brand: '#2dd4bf',
    brandStrong: '#5eead4',
    brandFg: '#042f2e',
    accent: '#fb7185',
    success: '#4ade80',
    danger: '#f87171',
    warning: '#fbbf24',
    ring: '#5eead4',
    viewer: '#0b1220',
  },
};

export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const RADIUS = { sm: 6, md: 10, lg: 16, pill: 999 } as const;
export const FONT = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28 } as const;
/** Tamaño mínimo de un objetivo táctil (WCAG 2.5.5 y guías de Android e iOS). */
export const MIN_TOUCH = 44;
