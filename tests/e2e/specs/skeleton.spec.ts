import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';
import { ATTRIBUTION, SKELETON, skeletonPoint, TARGETS } from '../support/skeleton';
import {
  expectCanvasChanged,
  frameAnterior,
  selectedHeading,
  stableCanvas,
  structureButton,
  viewerCanvas,
} from '../support/viewer';

/**
 * Primera entrega anatómica real (Fase 6): el esqueleto de BodyParts3D 4.0 en el visor 3D,
 * con WebGL real (SwiftShader en CI). Requiere `python manage.py import_bodyparts3d_skeleton` e
 * `import_fma_relations` (el flujo de CI los ejecuta después de los datos ficticios).
 */

async function openSkeleton(page: Page) {
  await page.goto('/viewer');
  const card = page.getByRole('listitem').filter({ hasText: SKELETON });
  await expect(card.getByText('CC BY 4.0')).toBeVisible();
  await card.getByRole('link', { name: 'Abrir en el visor' }).click();
  await expect(page).toHaveURL(/\/viewer\/[0-9a-f-]{36}$/);
  await page.goto(`${page.url()}?calidad=alta`);
  await expect(page.getByText('Detalle: HIGH')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Mejorando el nivel de detalle…')).toBeHidden({ timeout: 60_000 });
}

/** Panel de la estructura seleccionada (columna derecha). */
const selection = (page: Page) =>
  page
    .locator('section, aside')
    .filter({ has: page.getByText('Quitar la selección') })
    .last();

test.describe('esqueleto real (BodyParts3D 4.0)', () => {
  test('carga, selección, resaltado, aislamiento, ocultación, cámara y ficha', async ({ page }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await test.step('carga el modelo real con su licencia y sin aviso de datos ficticios', async () => {
      await openSkeleton(page);
      await expect(page.getByText(`Licencia: CC BY 4.0 · ${ATTRIBUTION}`)).toBeVisible();
      await expect(page.getByText(/Modelo FICTICIO de prueba/)).toHaveCount(0);
      await expect(page.getByText('147 de 147 estructuras')).toBeVisible();
    });

    await test.step('un clic selecciona un hueso individual y lo resalta', async () => {
      await frameAnterior(page);
      const before = await viewerCanvas(page).screenshot();
      const frontal = await skeletonPoint(page, TARGETS.frontalBone);
      await page.mouse.click(frontal.x, frontal.y);
      await expect(selectedHeading(page, 'Hueso frontal')).toBeVisible();
      await expect(page.getByText('Seleccionado: Hueso frontal.')).toBeAttached();
      await expect(selection(page).getByText('Neumático', { exact: true })).toBeVisible();
      await expectCanvasChanged(page, before);
    });

    await test.step('el clic en un hueso par dice qué lado se pulsó (el coxal izquierdo)', async () => {
      // La ficha abierta estrecha el lienzo: se vuelve a encuadrar antes de calcular el punto.
      await frameAnterior(page);
      const hip = await skeletonPoint(page, TARGETS.leftHipBone);
      await page.mouse.click(hip.x, hip.y);
      await expect(selectedHeading(page, 'Hueso coxal')).toBeVisible();
      // Estructura genérica (los dos coxales se resaltan), pero el clic dice qué lado era.
      await expect(selection(page).getByText('Lado pulsado')).toBeVisible();
      await expect(selection(page).getByText('Izquierdo', { exact: true })).toBeVisible();
    });

    await test.step('búsqueda en la lista, aislamiento y vuelta a todo el esqueleto', async () => {
      await page.getByLabel('Buscar estructura').fill('fémur');
      await expect(page.getByText('1 de 147 estructuras')).toBeVisible();
      // En la lista (la ficha abierta del coxal también enlaza con el fémur, su articulación).
      await structureButton(page.getByRole('tabpanel', { name: 'Estructuras' }), 'Fémur').click();
      await expect(selectedHeading(page, 'Fémur')).toBeVisible();
      await expect(selection(page).getByText('Izquierda, Derecha', { exact: true })).toBeVisible();
      await expect(selection(page).getByText('Largo', { exact: true })).toBeVisible();
      const whole = await stableCanvas(page);
      await selection(page).getByRole('button', { name: 'Aislar', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Quitar el aislamiento' })).toBeVisible();
      await expectCanvasChanged(page, whole);
      await page.getByRole('button', { name: 'Quitar el aislamiento' }).click();
      await expect(page.getByRole('button', { name: 'Quitar el aislamiento' })).toHaveCount(0);
    });

    await test.step('ocultar un hueso y volver a mostrarlo', async () => {
      await selection(page).getByRole('button', { name: 'Ocultar', exact: true }).click();
      await expect(page.getByRole('listitem').filter({ hasText: 'Fémur' })).toContainText(
        'no visible',
      );
      await page.getByRole('button', { name: 'Mostrar todo' }).click();
      await expect(page.getByRole('listitem').filter({ hasText: 'Fémur' })).not.toContainText(
        'no visible',
      );
    });

    await test.step('girar y acercar con el teclado', async () => {
      await frameAnterior(page);
      const still = await stableCanvas(page);
      await viewerCanvas(page).focus();
      await page.keyboard.press('ArrowLeft');
      await expectCanvasChanged(page, still);
      const rotated = await stableCanvas(page);
      await page.keyboard.press('+');
      await expectCanvasChanged(page, rotated);
    });

    await test.step('sin errores de renderizado', async () => {
      await page.getByRole('tab', { name: 'Rendimiento' }).click();
      await expect(page.getByText('0 / 0 / 0')).toBeVisible();
    });

    await test.step('la ficha completa del hueso, con su revisión académica pendiente', async () => {
      await page.getByRole('tab', { name: 'Estructuras' }).click();
      await selection(page).getByRole('link', { name: 'Abrir la ficha completa' }).click();
      await expect(page).toHaveURL(/\/atlas\/structures\/[0-9a-f-]{36}$/);
      await expect(page.getByRole('heading', { name: 'Fémur', level: 1 })).toBeVisible();
      await expect(
        page.getByText(
          'Pendiente de revisión académica: un revisor académico todavía no ha validado esta versión.',
        ),
      ).toBeVisible();
      await expect(page.getByText('Hueso largo par del muslo.', { exact: false })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Muslo' }).first()).toBeVisible();
      await expect(page.getByText('FMA FMA9611')).toBeVisible();
    });

    await test.step('sus articulaciones (FMA 5.1.0) enlazan con las fichas de los otros huesos', async () => {
      const joints = page.locator('[data-section="joints"]');
      await expect(joints.getByRole('heading', { name: 'Articulaciones' })).toBeVisible();
      for (const name of ['Hueso coxal', 'Patela', 'Tibia']) {
        await expect(joints.getByRole('link', { name, exact: true })).toBeVisible();
      }
      await joints.getByRole('link', { name: 'Tibia', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Tibia', level: 1 })).toBeVisible();
      const tibia = page.locator('[data-section="joints"]');
      for (const name of ['Fémur', 'Fíbula', 'Talus']) {
        await expect(tibia.getByRole('link', { name, exact: true })).toBeVisible();
      }
    });

    expect(errors).toEqual([]);
  });
});
