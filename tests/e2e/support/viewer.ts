import { expect, type Locator, type Page } from '@playwright/test';

import { describePngDifference, PIXEL_NOISE, pngsDiffer } from './png';

/**
 * Utilidades compartidas de las pruebas E2E del visor 3D sobre el modelo geométrico
 * FICTICIO que crea `python manage.py seed_fictitious_content`.
 */

export const MODEL = '[FICTICIO] Modelo de ejemplo del brazo';

/** Radio de la esfera que envuelve el modelo ficticio (cajas de ±0,4 × ±0,55 × ±0,1 m). */
const MODEL_RADIUS = Math.hypot(0.4, 0.55, 0.1);

export const viewerCanvas = (page: Page): Locator => page.getByTestId('viewer-canvas');

/**
 * Punto de pantalla de una coordenada del modelo en la vista anterior (cámara en +Z, campo
 * de visión de 45° y el mismo encuadre que computeView del núcleo). Solo es válido justo
 * después de encuadrar con la vista anterior y con el tamaño actual del lienzo: si el lienzo
 * cambia de tamaño (p. ej., al abrirse la ficha en una columna), hay que volver a encuadrar.
 */
export async function screenPoint(page: Page, x: number, y: number) {
  const box = await viewerCanvas(page).boundingBox();
  if (!box) throw new Error('El lienzo no tiene tamaño');
  const halfFov = Math.PI / 8;
  const aspect = box.width / box.height;
  const limiting = Math.min(2 * halfFov, 2 * Math.atan(Math.tan(halfFov) * aspect));
  const distance = (MODEL_RADIUS / Math.sin(limiting / 2)) * 1.15;
  const halfHeight = Math.tan(halfFov) * distance;
  return {
    x: box.x + box.width / 2 + (x / (halfHeight * aspect)) * (box.width / 2),
    y: box.y + box.height / 2 - (y / halfHeight) * (box.height / 2),
  };
}

interface CanvasChange {
  atMs: number;
  before: Buffer;
  after: Buffer;
  box: string;
  clears: number;
}

/** Borrados del lienzo WebGL contados por el fixture (support/fixtures.ts); -1 si no hay. */
const webglClears = (page: Page): Promise<number> =>
  page.evaluate(
    () => (window as unknown as { __e2eWebgl?: { clears: number } }).__e2eWebgl?.clears ?? -1,
  );

async function canvasBox(page: Page): Promise<string> {
  const box = await viewerCanvas(page).boundingBox();
  return box
    ? `${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}×${Math.round(box.height)}`
    : 'sin caja';
}

/** Informe de por qué la imagen no se estabiliza: se imprime en el registro de la CI. */
async function unstableCanvasReport(page: Page, changes: readonly CanvasChange[]) {
  const lines = changes.map((change, index) => {
    const previous = changes[index - 1];
    const painted = previous ? ` (+${change.clears - previous.clears})` : '';
    return (
      `  t=${change.atMs} ms · caja ${change.box} · borrados WebGL ${change.clears}${painted} · ` +
      describePngDifference(change.before, change.after)
    );
  });
  const buffer = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="viewer-canvas"] canvas');
    return canvas instanceof HTMLCanvasElement ? `${canvas.width}×${canvas.height}` : 'sin lienzo';
  });
  const overlay = (await viewerCanvas(page).locator('xpath=..').innerText())
    .replace(/\s+/g, ' ')
    .slice(0, 600);
  return [
    'Últimos cambios entre capturas seguidas (t desde el inicio de la espera):',
    ...lines,
    `Búfer de dibujo WebGL: ${buffer}`,
    `Texto sobre el lienzo: ${overlay}`,
  ].join('\n');
}

/**
 * Espera a que la imagen del lienzo deje de cambiar (cámara quieta) y la devuelve. Dos
 * capturas cuentan como iguales si ningún píxel difiere más que el ruido de composición
 * (PIXEL_NOISE). Si no se estabiliza, el error describe los últimos cambios: qué píxeles, si
 * el lienzo cambió de tamaño, si WebGL siguió pintando y qué texto había encima.
 */
export async function stableCanvas(page: Page): Promise<Buffer> {
  const start = Date.now();
  const changes: CanvasChange[] = [];
  let previous = await viewerCanvas(page).screenshot();
  try {
    await expect
      .poll(
        async () => {
          await page.waitForTimeout(250);
          const current = await viewerCanvas(page).screenshot();
          const same = !pngsDiffer(previous, current);
          if (!same) {
            changes.push({
              atMs: Date.now() - start,
              before: previous,
              after: current,
              box: await canvasBox(page),
              clears: await webglClears(page),
            });
            if (changes.length > 5) changes.shift();
          }
          previous = current;
          return same;
        },
        { timeout: 15_000 },
      )
      .toBe(true);
  } catch (error) {
    const report = await unstableCanvasReport(page, changes);
    throw new Error(`La imagen del lienzo no se estabilizó en 15 s.\n${report}`, {
      cause: error,
    });
  }
  return previous;
}

/**
 * Espera a que la imagen del lienzo cambie respecto a ``before`` más que el ruido de
 * composición (PIXEL_NOISE): un píxel que varía en 1 unidad no cuenta como cambio.
 */
export async function expectCanvasChanged(page: Page, before: Buffer): Promise<void> {
  let last = before;
  try {
    await expect
      .poll(
        async () => {
          last = await viewerCanvas(page).screenshot();
          return pngsDiffer(before, last);
        },
        { timeout: 15_000 },
      )
      .toBe(true);
  } catch (error) {
    throw new Error(
      `La imagen del lienzo no cambió en 15 s (más allá del ruido de ${PIXEL_NOISE}): ` +
        describePngDifference(before, last),
      { cause: error },
    );
  }
}

/** Encabezado de la estructura seleccionada en la ficha del panel derecho. */
export const selectedHeading = (page: Page, name: string): Locator =>
  page.getByRole('heading', { level: 3, name, exact: true });

/** Botón de una estructura en la lista o el árbol (no el de «Añadir… a la comparación»). */
export function structureButton(scope: Page | Locator, name: string): Locator {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return scope.getByRole('button', { name: new RegExp(`^${escaped}`) });
}

/**
 * Vuelve a la vista anterior desde la barra inferior y espera a que la cámara se detenga.
 * Necesario antes de calcular puntos con screenPoint si el lienzo ha cambiado de tamaño o
 * la cámara se ha movido (girar, acercar...).
 */
export async function frameAnterior(page: Page): Promise<void> {
  await page
    .getByRole('toolbar', { name: 'Herramientas rápidas' })
    .getByLabel('Vista')
    .selectOption('ANTERIOR');
  await stableCanvas(page);
}
