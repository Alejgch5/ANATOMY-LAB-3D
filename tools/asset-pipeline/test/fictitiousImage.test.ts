import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import {
  encodePng,
  fictitiousDiagramPng,
  IMAGE_HEIGHT,
  IMAGE_WIDTH,
  LEGEND,
  renderFictitiousDiagram,
} from '../src/fictitiousImage.ts';
import { IMAGE_STORAGE_KEY } from '../src/generate-fictitious.ts';
import { sha256 } from '../src/inspect.ts';
import { DEV_ASSETS_DIR, SEED_DATA_FILE } from '../src/paths.ts';

const NODE_MAJOR = (await readFile(new URL('../../../.nvmrc', import.meta.url), 'utf8')).trim();
const REFERENCE_NODE = process.versions.node.split('.')[0] === NODE_MAJOR;

interface SeedImage {
  storage_key: string;
  size_bytes: number;
  checksum_sha256: string;
  width: number;
  height: number;
  legend: { key: string; structure: string }[];
}

const seed = JSON.parse(await readFile(SEED_DATA_FILE, 'utf8')) as { images: SeedImage[] };

function decode(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const idatLength = view.getUint32(33);
  const raw = inflateSync(png.subarray(41, 41 + idatLength));
  return { width, height, colorType: png[25], raw };
}

const pixel = (rgb: Uint8Array, x: number, y: number) =>
  Array.from(rgb.subarray((y * IMAGE_WIDTH + x) * 3, (y * IMAGE_WIDTH + x) * 3 + 3));

const hex = (value: string) =>
  [1, 3, 5].map((start) => parseInt(value.slice(start, start + 2), 16));

describe('esquema ficticio del brazo', () => {
  const rgb = renderFictitiousDiagram();

  it('es un PNG RGB válido con el tamaño anunciado', () => {
    const png = encodePng(IMAGE_WIDTH, IMAGE_HEIGHT, rgb);
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const decoded = decode(png);
    expect([decoded.width, decoded.height, decoded.colorType]).toEqual([640, 400, 2]);
    // Cada fila: un byte de filtro (0) y los píxeles tal cual.
    expect(decoded.raw.length).toBe(IMAGE_HEIGHT * (IMAGE_WIDTH * 3 + 1));
    expect(Array.from(decoded.raw.subarray(1, 1 + IMAGE_WIDTH * 3))).toEqual(
      Array.from(rgb.subarray(0, IMAGE_WIDTH * 3)),
    );
  });

  it('dibuja cada estructura de la leyenda con su color', () => {
    const color = (key: string) => hex(LEGEND.find((entry) => entry.key === key)?.color ?? '');
    expect(pixel(rgb, 5, 5)).toEqual(hex('#f4f6fa')); // fondo
    expect(pixel(rgb, 40, 200)).toEqual(color('leyenda-piel'));
    expect(pixel(rgb, 150, 200)).toEqual(color('leyenda-hueso'));
    expect(pixel(rgb, 270, 160)).toEqual(color('leyenda-musculo'));
    expect(pixel(rgb, 300, 245)).toEqual(color('leyenda-musculo-b'));
    expect(pixel(rgb, 430, 200)).toEqual(color('leyenda-articulacion'));
    expect(pixel(rgb, 320, 121)).toEqual(color('leyenda-nervio'));
    expect(pixel(rgb, 320, 266)).toEqual(color('leyenda-arteria'));
    expect(pixel(rgb, 320, 283)).toEqual(color('leyenda-vena'));
  });

  it('los metadatos del comando de datos describen el archivo publicado', async () => {
    const [image] = seed.images;
    const bytes = await readFile(`${DEV_ASSETS_DIR}/${IMAGE_STORAGE_KEY}`);
    expect(image?.storage_key).toBe(IMAGE_STORAGE_KEY);
    expect(image?.size_bytes).toBe(bytes.byteLength);
    expect(image?.checksum_sha256).toBe(sha256(bytes));
    expect([image?.width, image?.height]).toEqual([IMAGE_WIDTH, IMAGE_HEIGHT]);
    expect(image?.legend).toEqual(LEGEND.map(({ key, structure }) => ({ key, structure })));
  });

  // Los píxeles no dependen del motor; los bytes, de la versión de zlib de Node.
  it.skipIf(!REFERENCE_NODE)(`regenerar con Node ${NODE_MAJOR} da el mismo PNG`, () => {
    expect(sha256(fictitiousDiagramPng())).toBe(seed.images[0]?.checksum_sha256);
  });
});
