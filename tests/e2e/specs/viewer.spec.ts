import { expect, type Page, test } from '@playwright/test';

/**
 * Visor 3D con WebGL real (SwiftShader en CI) sobre el modelo geométrico FICTICIO que crea
 * `python manage.py seed_fictitious_content`. Ese paso es obligatorio antes de estas pruebas:
 * el flujo de CI lo ejecuta y docs/TESTING.md explica cómo hacerlo en local.
 */

const MODEL = '[FICTICIO] Modelo de ejemplo del brazo';

/** Radio de la esfera que envuelve el modelo ficticio (cajas de ±0,4 × ±0,55 × ±0,1 m). */
const MODEL_RADIUS = Math.hypot(0.4, 0.55, 0.1);

async function openModel(page: Page, quality: 'alta' | 'baja') {
  await page.goto('/viewer');
  const card = page.getByRole('listitem').filter({ hasText: MODEL });
  await card.getByRole('link', { name: 'Abrir en el visor' }).click();
  await expect(page).toHaveURL(/\/viewer\/[0-9a-f-]{36}$/);
  await page.goto(`${page.url()}?calidad=${quality}`);
}

/**
 * Punto de pantalla de una coordenada del modelo en la vista anterior inicial (cámara
 * en +Z, campo de visión de 45° y el mismo encuadre que computeView del núcleo).
 */
async function screenPoint(page: Page, x: number, y: number) {
  const box = await page.getByTestId('viewer-canvas').boundingBox();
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

const selectedHeading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 3, name, exact: true });

test.describe('visor 3D', () => {
  test('carga progresiva con Draco, selección, disección, cortes y etiquetas', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const draco = page.waitForResponse((response) =>
      response.url().endsWith('/decoders/draco/draco_decoder.wasm'),
    );
    const high = page.waitForResponse((response) => response.url().endsWith('/modelo-high.glb'));

    await test.step('carga primero el nivel LOW (Draco) y después el HIGH', async () => {
      await openModel(page, 'alta');
      expect((await draco).headers()['content-type']).toBe('application/wasm');
      expect((await high).headers()['content-type']).toBe('model/gltf-binary');
      await expect(page.getByText('Detalle: HIGH')).toBeVisible();
      await expect(page.getByText('Mejorando el nivel de detalle…')).toBeHidden();
      await expect(page.getByText(/Modelo FICTICIO de prueba/).first()).toBeVisible();
      const version = await page.evaluate(() => {
        const context = document.querySelector('canvas')?.getContext('webgl2');
        return context ? String(context.getParameter(context.VERSION)) : null;
      });
      expect(version).toContain('WebGL 2');
    });

    // Miembro izquierdo del sujeto (X+): a la derecha de la pantalla en la vista anterior.
    const limb = await screenPoint(page, 0.3, 0.25);

    await test.step('un clic en el modelo selecciona la estructura más superficial', async () => {
      await page.mouse.click(limb.x, limb.y);
      await expect(selectedHeading(page, '[FICTICIO] Piel de ejemplo')).toBeVisible();
      await expect(page.getByText('Seleccionado: [FICTICIO] Piel de ejemplo.')).toBeAttached();
    });

    await test.step('la disección retira capas sin tocar la geometría', async () => {
      await page.getByRole('tab', { name: 'Capas' }).click();
      await page.getByLabel(/Capas retiradas/).fill('2');
      await expect(page.getByText('Capas retiradas: 2 de 8')).toBeVisible();
      await page.mouse.click(limb.x, limb.y);
      await expect(selectedHeading(page, '[FICTICIO] Músculo de ejemplo')).toBeVisible();
      await expect(page.getByText('Lateralidad')).toBeVisible();
    });

    await test.step('relaciones publicadas resaltadas en el modelo', async () => {
      const toggle = page.getByLabel(/Resaltar las relaciones en el modelo/);
      await toggle.check();
      await expect(toggle).toBeChecked();
    });

    await test.step('plano sagital y todas las etiquetas', async () => {
      await page.getByRole('tab', { name: 'Herramientas' }).click();
      await page.getByRole('checkbox', { name: 'Corte Sagital' }).check();
      await page.getByRole('radio', { name: 'Todas' }).check();
      await expect(
        page.getByTestId('viewer-labels').locator('span:not([hidden])').first(),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Restablecer el modelo' }).click();
      await expect(page.getByRole('checkbox', { name: 'Corte Sagital' })).not.toBeChecked();
    });

    await test.step('búsqueda y selección desde la lista', async () => {
      await page.getByRole('tab', { name: 'Estructuras' }).click();
      await page.getByLabel('Buscar estructura').fill('vena');
      await expect(page.getByText('1 de 9 estructuras')).toBeVisible();
      await page.getByRole('button', { name: /^\[FICTICIO\] Vena de ejemplo/ }).click();
      await expect(selectedHeading(page, '[FICTICIO] Vena de ejemplo')).toBeVisible();
    });

    await test.step('métricas sin errores de renderizado', async () => {
      await page.getByRole('tab', { name: 'Rendimiento' }).click();
      await expect(page.getByRole('radio', { name: 'Alta' })).toBeChecked();
      await expect(page.getByText('0 / 0 / 0')).toBeVisible();
    });

    expect(errors).toEqual([]);
  });

  test('con calidad baja solo se descarga el nivel LOW', async ({ page }) => {
    const models: string[] = [];
    page.on('response', (response) => {
      if (response.url().includes('/dev-assets/')) models.push(response.url());
    });
    await openModel(page, 'baja');
    await expect(page.getByText('Detalle: LOW')).toBeVisible();
    expect(models.every((url) => url.endsWith('/modelo-low.glb'))).toBe(true);
  });
});
