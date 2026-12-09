import { inflateSync } from 'node:zlib';

/**
 * Decodificador PNG mínimo para el diagnóstico de las pruebas del visor: lee las capturas de
 * Playwright (8 bits por canal, RGB o RGBA, sin entrelazado) y describe en qué se diferencian
 * dos de ellas. No es un decodificador general.
 */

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

/** Resumen legible de lo que cambia entre dos capturas PNG del mismo elemento. */
export function describePngDifference(before: Buffer, after: Buffer): string {
  let first: DecodedPng;
  let second: DecodedPng;
  try {
    first = decodePng(before);
    second = decodePng(after);
  } catch (error) {
    return `no se pudieron comparar: ${(error as Error).message}`;
  }
  if (first.width !== second.width || first.height !== second.height) {
    return `cambia el tamaño: ${first.width}×${first.height} → ${second.width}×${second.height}`;
  }
  let changed = 0;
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
      maxDelta = Math.max(maxDelta, delta);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (changed === 0) return 'mismos píxeles (solo cambia la codificación)';
  const percent = ((changed * 100) / (first.width * first.height)).toFixed(2);
  return (
    `${changed} píxeles distintos (${percent} %) en x=${minX}…${maxX}, y=${minY}…${maxY} ` +
    `de ${first.width}×${first.height}; diferencia máxima por canal ${maxDelta}`
  );
}
