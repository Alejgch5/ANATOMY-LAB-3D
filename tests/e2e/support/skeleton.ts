import type { Page } from '@playwright/test';

import { viewerCanvas } from './viewer';

/**
 * Utilidades de las pruebas E2E del esqueleto REAL de BodyParts3D 4.0, que crea
 * `python manage.py import_bodyparts3d_skeleton` (ver docs/TESTING.md).
 */

export const SKELETON = 'Esqueleto humano (BodyParts3D 4.0)';
export const ATTRIBUTION =
  'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International';

type Point = readonly [x: number, y: number, z: number];

/** Esfera envolvente de la caja del nivel HIGH (metros), la que usa computeView del núcleo. */
const SPHERE = { center: [0, 0.7829, 0.109] as Point, radius: 0.9216 };

/**
 * Puntos de la superficie, en la vista anterior, cuyo entorno (±2 cm) acierta en el nodo
 * indicado antes que en ningún otro. Calculados con la geometría HIGH: si se regenera el
 * modelo, hay que recalcularlos.
 */
export const TARGETS = {
  /** FJ3200 · hueso frontal (impar). */
  frontalBone: [-0.0007, 1.5754, 0.1756],
  /** FJ3288 · hueso coxal izquierdo (X+ es la izquierda del sujeto). */
  leftHipBone: [0.0844, 0.855, 0.0932],
} as const satisfies Record<string, Point>;

/**
 * Punto de pantalla de una coordenada del modelo en la vista anterior: cámara en +Z sobre el
 * centro de la esfera, campo de visión de 45° y margen de 1,15, como computeView. Solo vale
 * justo después de encuadrar con la vista anterior (frameAnterior) y con el tamaño actual del
 * lienzo.
 */
export async function skeletonPoint(page: Page, [x, y, z]: Point) {
  const box = await viewerCanvas(page).boundingBox();
  if (!box) throw new Error('El lienzo no tiene tamaño');
  const halfFov = Math.PI / 8;
  const aspect = box.width / box.height;
  const limiting = Math.min(2 * halfFov, 2 * Math.atan(Math.tan(halfFov) * aspect));
  const distance = (SPHERE.radius / Math.sin(limiting / 2)) * 1.15;
  const [cx, cy, cz] = SPHERE.center;
  const depth = distance - (z - cz);
  const halfHeight = Math.tan(halfFov) * depth;
  return {
    x: box.x + box.width / 2 + ((x - cx) / (halfHeight * aspect)) * (box.width / 2),
    y: box.y + box.height / 2 - ((y - cy) / halfHeight) * (box.height / 2),
  };
}
