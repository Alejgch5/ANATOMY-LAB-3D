import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';
import {
  expectCanvasChanged,
  selectedHeading,
  stableCanvas,
  structureButton,
} from '../support/viewer';

/**
 * Anatomía completa (Fase 6): el cuerpo humano de BodyParts3D 4.0 en el visor, con sus capas,
 * y las relaciones de FMA 5.1.0 en las fichas, también hacia estructuras que este modelo no
 * tiene (el nervio mediano, que modela Z-Anatomy). Requiere `import_bodyparts3d_body`,
 * `import_z_anatomy` e `import_fma_relations` (la CI los ejecuta).
 */
const BODY = 'Cuerpo humano (BodyParts3D 4.0)';

/** Panel de la estructura seleccionada (columna derecha). */
const selection = (page: Page) =>
  page
    .locator('section, aside')
    .filter({ has: page.getByText('Quitar la selección') })
    .last();

test.describe('cuerpo humano completo (BodyParts3D 4.0 y FMA 5.1.0)', () => {
  test('capas, un músculo con su inervación y el nervio que la da', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await test.step('carga el modelo completo con su licencia', async () => {
      await page.goto('/viewer');
      const card = page.getByRole('listitem').filter({ hasText: BODY });
      await expect(card.getByText('CC BY 4.0')).toBeVisible();
      await card.getByRole('link', { name: 'Abrir en el visor' }).click();
      await expect(page).toHaveURL(/\/viewer\/[0-9a-f-]{36}$/);
      await page.goto(`${page.url()}?calidad=baja`);
      await expect(page.getByText('Detalle: LOW')).toBeVisible({ timeout: 120_000 });
      await expect(page.getByText('1044 de 1044 estructuras')).toBeVisible();
    });

    await test.step('quitar la capa de la piel deja ver los músculos', async () => {
      await page.getByRole('tab', { name: 'Capas' }).click();
      await expect(page.getByRole('checkbox', { name: 'Músculos' })).toBeChecked();
      const withSkin = await stableCanvas(page);
      await page.getByRole('checkbox', { name: 'Piel' }).uncheck();
      await expectCanvasChanged(page, withSkin);
    });

    await test.step('un músculo con su inervación de FMA', async () => {
      await page.getByRole('tab', { name: 'Estructuras' }).click();
      await page.getByLabel('Buscar estructura').fill('oponente del pulgar');
      const list = page.getByRole('tabpanel', { name: 'Estructuras' });
      await structureButton(list, 'Oponente del pulgar').click();
      await expect(selectedHeading(page, 'Oponente del pulgar')).toBeVisible();
      await selection(page).getByRole('link', { name: 'Abrir la ficha completa' }).click();
      await expect(
        page.getByRole('heading', { name: 'Oponente del pulgar', level: 1 }),
      ).toBeVisible();
      const innervation = page.locator('[data-section="innervation"]');
      await innervation.getByRole('link', { name: 'Nervio mediano', exact: true }).click();
    });

    await test.step('el nervio enlaza con lo que inerva', async () => {
      // BodyParts3D 4.0 no modela el nervio mediano: su modelo 3D es el de Z-Anatomy (ADR 0038).
      await expect(page.getByRole('heading', { name: 'Nervio mediano', level: 1 })).toBeVisible();
      await expect(page.getByText('Nervio par del miembro superior.')).toBeVisible();
      const territory = page.locator('[data-section="innervatedTerritory"]');
      await expect(
        territory.getByRole('link', { name: 'Oponente del pulgar', exact: true }),
      ).toBeVisible();
    });

    expect(errors).toEqual([]);
  });
});
