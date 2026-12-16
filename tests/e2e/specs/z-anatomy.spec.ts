import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';
import {
  expectCanvasChanged,
  selectedHeading,
  stableCanvas,
  structureButton,
} from '../support/viewer';

/**
 * Anatomía que BodyParts3D 4.0 no tiene (Fase 6, ADR 0038): el cuerpo de Z-Anatomy (CC BY-SA
 * 4.0) en el visor, con los nervios periféricos y los músculos que faltaban. Requiere
 * `import_bodyparts3d_body`, `import_z_anatomy` e `import_fma_relations` (la CI los ejecuta).
 */
const MODEL = 'Cuerpo humano (Z-Anatomy)';

/** Panel de la estructura seleccionada (columna derecha). */
const selection = (page: Page) =>
  page
    .locator('section, aside')
    .filter({ has: page.getByText('Quitar la selección') })
    .last();

test.describe('cuerpo humano de Z-Anatomy', () => {
  test('nervios periféricos y músculos que BodyParts3D no tiene', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await test.step('carga el modelo con su licencia y su atribución', async () => {
      await page.goto('/viewer');
      const card = page.getByRole('listitem').filter({ hasText: MODEL });
      await expect(card.getByText('CC BY-SA 4.0')).toBeVisible();
      await card.getByRole('link', { name: 'Abrir en el visor' }).click();
      await expect(page).toHaveURL(/\/viewer\/[0-9a-f-]{36}$/);
      await page.goto(`${page.url()}?calidad=baja`);
      await expect(page.getByText('Detalle: LOW')).toBeVisible({ timeout: 180_000 });
      await expect(page.getByText('1492 de 1492 estructuras')).toBeVisible();
      await expect(page.getByText(/"Z-Anatomy" - CC-BY-SA 4\.0/)).toBeVisible();
    });

    await test.step('quitar la capa de los músculos deja ver los nervios', async () => {
      await page.getByRole('tab', { name: 'Capas' }).click();
      await expect(page.getByRole('checkbox', { name: 'Nervios' })).toBeChecked();
      const withMuscles = await stableCanvas(page);
      await page.getByRole('checkbox', { name: 'Músculos' }).uncheck();
      await expectCanvasChanged(page, withMuscles);
    });

    await test.step('el nervio mediano tiene modelo 3D y lo que inerva', async () => {
      await page.getByRole('tab', { name: 'Estructuras' }).click();
      await page.getByLabel('Buscar estructura').fill('nervio mediano');
      const list = page.getByRole('tabpanel', { name: 'Estructuras' });
      await structureButton(list, 'Nervio mediano').click();
      await expect(selectedHeading(page, 'Nervio mediano')).toBeVisible();
      await expect(selection(page).getByText('Nervio par del miembro superior.')).toBeVisible();
      const panel = selection(page);
      await expect(
        panel.getByRole('heading', { name: 'Territorio de inervación (fibras sin precisar)' }),
      ).toBeVisible();
      await expect(
        panel.getByRole('button', { name: 'Abductor corto del pulgar', exact: true }),
      ).toBeVisible();
    });

    await test.step('un músculo que BodyParts3D no tenía', async () => {
      await page.getByLabel('Buscar estructura').fill('latísimo del dorso');
      const list = page.getByRole('tabpanel', { name: 'Estructuras' });
      await structureButton(list, 'Músculo latísimo del dorso').click();
      await expect(selectedHeading(page, 'Músculo latísimo del dorso')).toBeVisible();
      await selection(page).getByRole('link', { name: 'Abrir la ficha completa' }).click();
      await expect(
        page.getByRole('heading', { name: 'Músculo latísimo del dorso', level: 1 }),
      ).toBeVisible();
      await expect(page.getByText(/^Pendiente de revisión académica/).first()).toBeVisible();
    });

    expect(errors).toEqual([]);
  });
});
