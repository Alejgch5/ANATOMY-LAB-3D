/**
 * Esquema FICTICIO del brazo (imagen PNG de la biblioteca, Fase 5).
 *
 * Formas geométricas con los mismos colores que el modelo 3D ficticio: no es una
 * ilustración anatómica. No lleva texto: la leyenda está en el pie y en el texto
 * alternativo, que son accesibles. Solo usa operaciones exactas (+, −, ×, ÷ y comparación),
 * así que los píxeles no dependen del motor de JavaScript; los bytes del PNG dependen
 * además de la versión de zlib de Node (se fijan con la versión de .nvmrc).
 */
import { crc32, deflateSync } from 'node:zlib';

export const IMAGE_WIDTH = 640;
export const IMAGE_HEIGHT = 400;

type Rgb = readonly [number, number, number];

const hex = (value: string): Rgb => [
  Number.parseInt(value.slice(1, 3), 16),
  Number.parseInt(value.slice(3, 5), 16),
  Number.parseInt(value.slice(5, 7), 16),
];

const BACKGROUND = hex('#f4f6fa');

/** Clave de leyenda → estructura del comando de datos ficticios y su color. */
export const LEGEND = [
  { key: 'leyenda-piel', structure: 'skin', color: '#d9a88a' },
  { key: 'leyenda-hueso', structure: 'bone_a', color: '#e8dcc0' },
  { key: 'leyenda-musculo', structure: 'muscle', color: '#b3473f' },
  { key: 'leyenda-musculo-b', structure: 'muscle_b', color: '#c46a52' },
  { key: 'leyenda-articulacion', structure: 'joint', color: '#9ec7d6' },
  { key: 'leyenda-nervio', structure: 'nerve', color: '#e5c84f' },
  { key: 'leyenda-arteria', structure: 'artery', color: '#d0312d' },
  { key: 'leyenda-vena', structure: 'vein', color: '#3f5fbf' },
] as const;

type Shape = (x: number, y: number) => boolean;

/** Segmento con grosor (cápsula): distancia al segmento ≤ radio, sin raíces cuadradas. */
function capsule(ax: number, ay: number, bx: number, by: number, radius: number): Shape {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  return (x, y) => {
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length2));
    const px = ax + t * dx - x;
    const py = ay + t * dy - y;
    return px * px + py * py <= radius * radius;
  };
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Shape {
  return (x, y) => ((x - cx) * (x - cx)) / (rx * rx) + ((y - cy) * (y - cy)) / (ry * ry) <= 1;
}

const color = (key: (typeof LEGEND)[number]['key']): Rgb =>
  hex(LEGEND.find((entry) => entry.key === key)?.color ?? '#000000');

/** Capas de atrás adelante. */
const LAYERS: readonly [Shape, Rgb][] = [
  [capsule(116, 200, 524, 200, 96), color('leyenda-piel')],
  [capsule(130, 200, 510, 200, 16), color('leyenda-hueso')],
  [ellipse(270, 160, 135, 40), color('leyenda-musculo')],
  [ellipse(300, 240, 115, 30), color('leyenda-musculo-b')],
  [ellipse(430, 200, 22, 22), color('leyenda-articulacion')],
  [capsule(120, 126, 520, 116, 5), color('leyenda-nervio')],
  [capsule(120, 262, 520, 270, 5), color('leyenda-arteria')],
  [capsule(120, 279, 520, 287, 5), color('leyenda-vena')],
];

/** Píxeles RGB de la imagen, fila a fila. */
export function renderFictitiousDiagram(): Uint8Array {
  const pixels = new Uint8Array(IMAGE_WIDTH * IMAGE_HEIGHT * 3);
  for (let y = 0; y < IMAGE_HEIGHT; y += 1) {
    for (let x = 0; x < IMAGE_WIDTH; x += 1) {
      let rgb = BACKGROUND;
      for (const [inside, layerColor] of LAYERS) {
        if (inside(x + 0.5, y + 0.5)) rgb = layerColor;
      }
      pixels.set(rgb, (y * IMAGE_WIDTH + x) * 3);
    }
  }
  return pixels;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** PNG RGB de 8 bits sin entrelazado (filtro 0 en cada fila). */
export function encodePng(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 2, 0, 0, 0], 8); // profundidad 8, color RGB, compresión, filtro, sin entrelazado
  const stride = width * 3;
  const raw = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

export function fictitiousDiagramPng(): Uint8Array {
  return encodePng(IMAGE_WIDTH, IMAGE_HEIGHT, renderFictitiousDiagram());
}
