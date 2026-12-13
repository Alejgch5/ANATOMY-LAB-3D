import { describe, expect, it } from 'vitest';

import css from './index.css?raw';

/*
 * Contraste WCAG 2.x de los tokens de color (docs/DESIGN_SYSTEM.md).
 * Texto normal: >= 4.5:1 (1.4.3). Bordes de controles y anillo de foco: >= 3:1 (1.4.11).
 * --border es decorativo (tarjetas y separadores) y no se comprueba.
 */

type Rgb = readonly [number, number, number];
type Palette = Record<string, Rgb>;

const SURFACES = ['surface', 'surface-muted', 'surface-raised'] as const;
const TEXT_TOKENS = ['fg', 'fg-muted', 'brand', 'danger', 'success', 'warning', 'accent'] as const;
/**
 * Avisos e insignias: texto de un tono sobre un fondo tintado con el tinte más alto que usa la
 * interfaz (por ejemplo, `bg-warning/15 text-warning`; `bg-brand/10 text-brand-strong`). Un tinte
 * más alto oscurece el fondo en el tema claro y lo aclara en el oscuro: reduce el contraste.
 */
const TINTED: readonly [text: string, tint: string, alpha: number][] = [
  ['brand-strong', 'brand', 0.1],
  ['danger', 'danger', 0.1],
  ['success', 'success', 0.15],
  ['warning', 'warning', 0.15],
];
const NON_TEXT_TOKENS = ['border-strong', 'ring'] as const;

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;

function readPalette(selector: string): Palette {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
  if (!block) throw new Error(`No se encontró el bloque ${selector} en index.css`);
  const palette: Palette = {};
  for (const [, name, hex] of block.matchAll(/--([a-z-]+):\s*#([0-9a-f]{6})\s*;/gi)) {
    if (!name || !hex) continue;
    palette[name] = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)) as [
      number,
      number,
      number,
    ];
  }
  return palette;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function blend(color: Rgb, background: Rgb, alpha: number): Rgb {
  return color.map((value, index) =>
    Math.round(alpha * value + (1 - alpha) * (background[index] ?? 0)),
  ) as unknown as Rgb;
}

function color(palette: Palette, token: string): Rgb {
  const value = palette[token];
  if (!value) throw new Error(`Falta el token --${token}`);
  return value;
}

/** Devuelve los pares por debajo del mínimo, para que el fallo los nombre. */
function failures(pairs: [string, number][], minimum: number): string[] {
  return pairs
    .filter(([, ratio]) => ratio < minimum)
    .map(([label, ratio]) => `${label}: ${ratio.toFixed(2)}:1`);
}

describe('contraste de los tokens de color', () => {
  it('calcula la relación WCAG de referencia', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([255, 255, 255], [255, 255, 255])).toBe(1);
  });

  describe.each([
    ['claro', ':root'],
    ['oscuro', '.dark'],
  ])('tema %s', (_theme, selector) => {
    const palette = readPalette(selector);

    it('el texto cumple 4.5:1 sobre todas las superficies', () => {
      const pairs = TEXT_TOKENS.flatMap((token) =>
        SURFACES.map((surface): [string, number] => [
          `${token} / ${surface}`,
          contrast(color(palette, token), color(palette, surface)),
        ]),
      );
      pairs.push(
        ['brand-fg / brand', contrast(color(palette, 'brand-fg'), color(palette, 'brand'))],
        [
          'brand-fg / brand-strong',
          contrast(color(palette, 'brand-fg'), color(palette, 'brand-strong')),
        ],
      );
      expect(failures(pairs, AA_TEXT)).toEqual([]);
    });

    it('el texto de avisos e insignias cumple 4.5:1 sobre su fondo tintado', () => {
      const pairs = TINTED.flatMap(([text, tint, alpha]) =>
        SURFACES.map((surface): [string, number] => [
          `${text} / ${tint} ${alpha * 100} % sobre ${surface}`,
          contrast(
            color(palette, text),
            blend(color(palette, tint), color(palette, surface), alpha),
          ),
        ]),
      );
      expect(failures(pairs, AA_TEXT)).toEqual([]);
    });

    it('los bordes de controles y el foco cumplen 3:1', () => {
      const pairs = NON_TEXT_TOKENS.flatMap((token) =>
        SURFACES.map((surface): [string, number] => [
          `${token} / ${surface}`,
          contrast(color(palette, token), color(palette, surface)),
        ]),
      );
      expect(failures(pairs, AA_NON_TEXT)).toEqual([]);
    });
  });
});
