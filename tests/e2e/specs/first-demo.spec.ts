import type { Locator, Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';

import {
  expectCanvasChanged,
  frameAnterior,
  MODEL,
  screenPoint,
  selectedHeading,
  stableCanvas,
  structureButton,
  viewerCanvas,
} from '../support/viewer';

/**
 * Primera demostración funcional (sección 25 del documento maestro), de principio a fin,
 * con WebGL real (SwiftShader en CI) y la red de contenido FICTICIO de
 * `python manage.py seed_fictitious_content`. Cada paso del documento es un test.step con su
 * número. Los datos son de prueba y la interfaz los marca como FICTICIOS: no son anatomía
 * validada.
 */

const card = (page: Page): Locator =>
  page.getByRole('complementary', { name: 'Ficha de la selección' });

/** Sección de la ficha por tipo (atributo data-section con el identificador de la sección). */
const section = (scope: Locator | Page, id: string): Locator =>
  scope.locator(`[data-section="${id}"]`);

/** Bloque de la ficha compacta titulado con un h4 (Función, Aplicación clínica). */
const block = (scope: Locator, title: string): Locator =>
  scope.getByRole('heading', { name: title, level: 4, exact: true }).locator('xpath=..');

test.describe('primera demostración funcional (sección 25)', () => {
  test('los 13 pasos: región, cámara, músculo, ficha, nervio, trayecto, relaciones y capas', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const toolbar = page.getByRole('toolbar', { name: 'Herramientas rápidas' });

    await test.step('1. Abrir ANATOMY LAB 3D', async () => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Anatomía humana en 3D para la universidad',
      );
      await page
        .getByRole('navigation', { name: 'Navegación principal' })
        .getByRole('link', { name: 'Atlas' })
        .click();
      await expect(page.getByRole('heading', { name: 'Atlas anatómico', level: 1 })).toBeVisible();
    });

    await test.step('2. Visualizar una región anatómica', async () => {
      await page
        .getByRole('region', { name: 'Explorar por regiones' })
        .getByRole('link', { name: 'Miembro superior' })
        .click();
      await expect(page.getByRole('heading', { name: 'Miembro superior', level: 1 })).toBeVisible();
      await page
        .getByRole('region', { name: 'Subregiones' })
        .getByRole('link', { name: /^Brazo/ })
        .click();
      await expect(page.getByRole('heading', { name: 'Brazo', level: 1 })).toBeVisible();
      await page
        .getByRole('region', { name: 'Modelos 3D de la región' })
        .getByRole('link', { name: 'Abrir en el visor 3D' })
        .click();
      await expect(page).toHaveURL(/\/viewer\/[0-9a-f-]{36}$/);
      await expect(page.getByRole('heading', { name: MODEL, level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Región: Brazo' })).toBeVisible();
      await expect(page.getByText(/^Detalle: (LOW|MEDIUM|HIGH)$/)).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText('Mejorando el nivel de detalle…')).toBeHidden({
        timeout: 30_000,
      });
      await expect(page.getByText('10 de 10 estructuras')).toBeVisible();
      await expect(page.getByText(/Modelo FICTICIO de prueba/).first()).toBeVisible();
    });

    const box = await viewerCanvas(page).boundingBox();
    if (!box) throw new Error('El lienzo no tiene tamaño');
    const center = { x: box.x + box.width / 2, y: box.y + box.height * 0.55 };

    await test.step('3. Rotar', async () => {
      const before = await stableCanvas(page);
      await page.mouse.move(center.x, center.y);
      await page.mouse.down();
      await page.mouse.move(center.x + 160, center.y + 20, { steps: 12 });
      await page.mouse.up();
      await expectCanvasChanged(page, before);
      // Arrastrar gira la cámara, pero no selecciona nada.
      await expect(card(page)).toHaveCount(0);
    });

    await test.step('4. Acercar y alejar', async () => {
      let before = await stableCanvas(page);
      await page.mouse.move(center.x, center.y);
      await page.mouse.wheel(0, -400);
      await expectCanvasChanged(page, before);
      before = await stableCanvas(page);
      await toolbar.getByRole('button', { name: 'Alejar' }).click();
      await expectCanvasChanged(page, before);
      before = await stableCanvas(page);
      await toolbar.getByRole('button', { name: 'Acercar' }).click();
      await expectCanvasChanged(page, before);
    });

    await test.step('5. Seleccionar un músculo', async () => {
      // Disección: se retiran la piel y la fascia para llegar al músculo con un clic.
      await page.getByRole('tab', { name: 'Capas' }).click();
      await page.getByLabel(/Capas retiradas/).fill('2');
      await expect(page.getByText('Capas retiradas: 2 de 8')).toBeVisible();
      await frameAnterior(page);
      // Miembro izquierdo del sujeto (X+): a la derecha de la pantalla en la vista anterior.
      const limb = await screenPoint(page, 0.3, 0.25);
      await page.mouse.click(limb.x, limb.y);
      await expect(selectedHeading(page, '[FICTICIO] Músculo de ejemplo A')).toBeVisible();
    });

    await test.step('6. Resaltar', async () => {
      await expect(page.getByText('Seleccionado: [FICTICIO] Músculo de ejemplo A.')).toBeAttached();
      await expect(page.getByTestId('viewer-labels')).toContainText(
        '[FICTICIO] Músculo de ejemplo A',
      );
      await page.getByRole('tab', { name: 'Estructuras' }).click();
      await expect(structureButton(page, '[FICTICIO] Músculo de ejemplo A')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    await test.step('7. Consultar su ficha', async () => {
      const panel = card(page);
      await expect(section(panel, 'origin')).toContainText('[FICTICIO] Hueso de ejemplo A');
      await expect(section(panel, 'origin')).toContainText('en [FICTICIO] Accidente de ejemplo');
      await expect(section(panel, 'insertion')).toContainText('[FICTICIO] Hueso de ejemplo B');
      await expect(section(panel, 'action')).toContainText('[FICTICIO] Acción de ejemplo A');
      await expect(section(panel, 'innervation')).toContainText(
        '[FICTICIO] Nervio de ejemplo (motora)',
      );
      await expect(section(panel, 'supply')).toContainText('[FICTICIO] Arteria de ejemplo');
      await expect(section(panel, 'compartment')).toContainText(
        '[FICTICIO] Compartimento de ejemplo',
      );
      await expect(section(panel, 'variants')).toContainText('[FICTICIO] Variante de ejemplo');
      await expect(block(panel, 'Función')).toContainText('función de ejemplo');
      await expect(block(panel, 'Aplicación clínica')).toContainText(
        'aplicación clínica de ejemplo',
      );
      await expect(panel.getByText(/Manual de ejemplo para desarrollo/)).toBeVisible();
      await expect(panel.getByRole('link', { name: 'Abrir la ficha completa' })).toHaveAttribute(
        'href',
        /^\/atlas\/structures\/[0-9a-f-]{36}$/,
      );
    });

    await test.step('8. Ocultarlo', async () => {
      await card(page).getByRole('button', { name: 'Ocultar' }).click();
      await expect(card(page).getByText('Oculta.')).toBeVisible();
      await expect(structureButton(page, '[FICTICIO] Músculo de ejemplo A')).toContainText(
        'no visible',
      );
      // Oculto, el clic en el mismo punto llega a la estructura que tenía detrás.
      await frameAnterior(page);
      const limb = await screenPoint(page, 0.3, 0.25);
      await page.mouse.click(limb.x, limb.y);
      await expect(selectedHeading(page, '[FICTICIO] Hueso de ejemplo A')).toBeVisible();
    });

    await test.step('9. Seleccionar un nervio', async () => {
      await page.getByRole('button', { name: 'Árbol anatómico' }).click();
      const tree = page.getByRole('list', { name: 'Árbol anatómico' });
      await expect(tree.getByRole('button', { name: /^Brazo/ })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      await structureButton(tree, '[FICTICIO] Nervio de ejemplo').click();
      await expect(selectedHeading(page, '[FICTICIO] Nervio de ejemplo')).toBeVisible();
    });

    await test.step('10. Consultar su trayecto', async () => {
      const panel = card(page);
      await expect(section(panel, 'course')).toContainText(
        '[FICTICIO] Trayecto de ejemplo: nace del plexo de ejemplo',
      );
      await expect(section(panel, 'roots')).toContainText('[FICTICIO] R1-R2');
      await expect(panel.getByText('Mixto')).toBeVisible();
      // En el modelo: el nervio completo con el resto translúcido.
      const before = await stableCanvas(page);
      const trace = panel.getByRole('button', { name: 'Ver el recorrido en el modelo' });
      await trace.click();
      await expect(trace).toHaveAttribute('aria-pressed', 'true');
      await expectCanvasChanged(page, before);
    });

    await test.step('11. Consultar los músculos que inerva', async () => {
      const panel = card(page);
      const motor = section(panel, 'motorTerritory');
      await expect(motor.getByRole('button', { name: /Músculo de ejemplo/ })).toHaveText([
        '[FICTICIO] Músculo de ejemplo A',
        '[FICTICIO] Músculo de ejemplo B',
      ]);
      await expect(section(panel, 'sensoryTerritory')).toContainText('[FICTICIO] Piel de ejemplo');
      const before = await stableCanvas(page);
      const highlight = panel.getByRole('button', {
        name: 'Resaltar en el modelo: Territorio motor',
      });
      await highlight.click();
      await expect(highlight).toHaveAttribute('aria-pressed', 'true');
      await expectCanvasChanged(page, before);
    });

    await test.step('12. Mostrar estructuras relacionadas', async () => {
      const panel = card(page);
      const related = panel.getByLabel(/Resaltar las relaciones en el modelo \(4 en este modelo\)/);
      await related.check();
      await expect(related).toBeChecked();
      // Relaciones del nervio que no son de ninguna sección del tipo y estructuras fuera del modelo.
      await expect(panel.getByText('Es adyacente a')).toBeVisible();
      await expect(
        panel.getByRole('button', { name: '[FICTICIO] Arteria de ejemplo' }),
      ).toBeVisible();
      await expect(section(panel, 'plexuses')).toContainText('[FICTICIO] Plexo de ejemplo');
      await expect(section(panel, 'plexuses')).toContainText('no está en este modelo');
    });

    await test.step('13. Activar y desactivar capas', async () => {
      await page.getByRole('tab', { name: 'Capas' }).click();
      const nerves = page.getByRole('checkbox', { name: 'Nervios' });
      const before = await stableCanvas(page);
      await nerves.uncheck();
      await expect(card(page).getByText('Su capa está desactivada.')).toBeVisible();
      await expectCanvasChanged(page, before);
      await nerves.check();
      await expect(card(page).getByText('Su capa está desactivada.')).toBeHidden();
      await expect(nerves).toBeChecked();
    });

    expect(errors).toEqual([]);
  });

  test('del buscador a la ficha completa y de la ficha al modelo 3D', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    // Con la anatomía real hay muchos nervios: se busca el ficticio por su nombre.
    await page.getByRole('combobox', { name: 'Buscar en el atlas' }).fill('nervio de ejemplo');
    await page.getByRole('option', { name: /^\[FICTICIO\] Nervio de ejemplo/ }).click();

    await expect(
      page.getByRole('heading', { name: '[FICTICIO] Nervio de ejemplo', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText(/Contenido FICTICIO de prueba/)).toBeVisible();
    const crumbs = page.getByRole('navigation', { name: 'Ruta de navegación' });
    await expect(crumbs.getByRole('link', { name: 'Brazo' })).toBeVisible();
    await expect(section(page, 'course')).toContainText('[FICTICIO] Trayecto de ejemplo');
    await expect(section(page, 'motorTerritory').getByRole('link')).toHaveText([
      '[FICTICIO] Músculo de ejemplo A',
      '[FICTICIO] Músculo de ejemplo B',
    ]);
    await expect(section(page, 'plexuses')).toContainText('[FICTICIO] Plexo de ejemplo');
    await expect(page.getByRole('heading', { name: 'Bibliografía' })).toBeVisible();

    await page.getByRole('link', { name: /^Ver en el modelo 3D/ }).click();
    await expect(page).toHaveURL(/\/viewer\/[0-9a-f-]{36}\?estructura=[0-9a-f-]{36}$/);
    await expect(selectedHeading(page, '[FICTICIO] Nervio de ejemplo')).toBeVisible({
      timeout: 30_000,
    });
    await expect(section(card(page), 'course')).toContainText('[FICTICIO] Trayecto de ejemplo');
  });
});
