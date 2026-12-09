import { inflateSync } from 'node:zlib';

/**
 * Comparación de capturas del visor con un decodificador PNG mínimo: lee las capturas de
 * Playwright (8 bits por canal, RGB o RGBA, sin entrelazado). No es un decodificador general.
 */

/**
 * Diferencia por canal que se trata como ruido de composición. En GitHub Actions, entre dos
 * capturas seguidas del lienzo quieto, un píxel del texto superpuesto variaba en 1 unidad sin
 * que WebGL volviera a pintar (docs/TESTING.md, «Primeras ejecuciones en GitHub»). Un cambio
 * real de la escena (cámara, capas, resaltado) supera con mucho este umbral.
 */
export const PIXEL_NOISE = 2;

interface DecodedPng {
  width: number;
  height: number;
  channels: number;
  pixels: Uint8Array;
}

function decodePng(buffer: Buffer): DecodedPng {
  let offset = 8; // firma PNG
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  const chunks: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? -1;
      interlace = data[12] ?? 0;
    } else if (type === 'IDAT') {
      chunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (bitDepth !== 8 || channels === 0 || interlace !== 0) {
    throw new Error(`PNG no admitido (profundidad ${bitDepth}, tipo de color ${colorType})`);
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * channels;
  const pixels = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = pixels.subarray(y * stride, (y + 1) * stride);
    const above = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? (row[x - channels] ?? 0) : 0;
      const up = above ? (above[x] ?? 0) : 0;
      const upLeft = above && x >= channels ? (above[x - channels] ?? 0) : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const toLeft = Math.abs(estimate - left);
        const toUp = Math.abs(estimate - up);
        const toUpLeft = Math.abs(estimate - upLeft);
        predictor = toLeft <= toUp && toLeft <= toUpLeft ? left : toUp <= toUpLeft ? up : upLeft;
      } else if (filter !== 0) {
        throw new Error(`Filtro PNG desconocido: ${filter}`);
      }
      row[x] = ((line[x] ?? 0) + predictor) & 0xff;
    }
  }
  return { width, height, channels, pixels };
}

interface PngDifference {
  /** Texto si no se pudieron comparar (tamaño distinto o formato no admitido). */
  incomparable: string | null;
  /** Píxeles con alguna diferencia. */
  changed: number;
  /** Píxeles cuya diferencia supera el ruido (PIXEL_NOISE). */
  significant: number;
  maxDelta: number;
  region: string;
  size: string;
  total: number;
}

function comparePngs(before: Buffer, after: Buffer): PngDifference {
  const empty = { changed: 0, significant: 0, maxDelta: 0, region: '', size: '', total: 0 };
  let first: DecodedPng;
  let second: DecodedPng;
  try {
    first = decodePng(before);
    second = decodePng(after);
  } catch (error) {
    return { ...empty, incomparable: `no se pudieron comparar: ${(error as Error).message}` };
  }
  if (first.width !== second.width || first.height !== second.height) {
    const change = `${first.width}×${first.height} → ${second.width}×${second.height}`;
    return { ...empty, incomparable: `cambia el tamaño: ${change}` };
  }
  let changed = 0;
  let significant = 0;
  let maxDelta = 0;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < first.height; y += 1) {
    for (let x = 0; x < first.width; x += 1) {
      const a = (y * first.width + x) * first.channels;
      const b = (y * second.width + x) * second.channels;
      let delta = 0;
      for (let channel = 0; channel < 3; channel += 1) {
        delta = Math.max(
          delta,
          Math.abs((first.pixels[a + channel] ?? 0) - (second.pixels[b + channel] ?? 0)),
        );
      }
      if (delta === 0) continue;
      changed += 1;
      if (delta > PIXEL_NOISE) significant += 1;
      maxDelta = Math.max(maxDelta, delta);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return {
    incomparable: null,
    changed,
    significant,
    maxDelta,
    region: `x=${minX}…${maxX}, y=${minY}…${maxY}`,
    size: `${first.width}×${first.height}`,
    total: first.width * first.height,
  };
}

/**
 * true si la escena cambió entre dos capturas: algún píxel difiere más que el ruido de
 * composición, o la captura cambió de tamaño.
 */
export function pngsDiffer(before: Buffer, after: Buffer): boolean {
  if (before.equals(after)) return false;
  const difference = comparePngs(before, after);
  return difference.incomparable !== null || difference.significant > 0;
}

/** Resumen legible de lo que cambia entre dos capturas PNG del mismo elemento. */
export function describePngDifference(before: Buffer, after: Buffer): string {
  if (before.equals(after)) return 'capturas idénticas';
  const difference = comparePngs(before, after);
  if (difference.incomparable !== null) return difference.incomparable;
  if (difference.changed === 0) return 'mismos píxeles (solo cambia la codificación)';
  const percent = ((difference.changed * 100) / difference.total).toFixed(2);
  return (
    `${difference.changed} píxeles distintos (${percent} %; ${difference.significant} por ` +
    `encima del ruido de ${PIXEL_NOISE}) en ${difference.region} de ${difference.size}; ` +
    `diferencia máxima por canal ${difference.maxDelta}`
  );
}
