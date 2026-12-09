import { expect, type Locator, type Page } from '@playwright/test';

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

/** Espera a que la imagen del lienzo deje de cambiar (cámara quieta) y la devuelve. */
export async function stableCanvas(page: Page): Promise<Buffer> {
  let previous = await viewerCanvas(page).screenshot();
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(250);
        const current = await viewerCanvas(page).screenshot();
        const same = current.equals(previous);
        previous = current;
        return same;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return previous;
}

/** Espera a que la imagen del lienzo cambie respecto a ``before``. */
export async function expectCanvasChanged(page: Page, before: Buffer): Promise<void> {
  await expect
    .poll(async () => (await viewerCanvas(page).screenshot()).equals(before), {
      timeout: 15_000,
    })
    .toBe(false);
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
