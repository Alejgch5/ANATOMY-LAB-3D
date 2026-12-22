import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';
import {
  expectCanvasChanged,
  selectedHeading,
  stableCanvas,
  structureButton,
} from '../support/viewer';

/**
 * Anatomía femenina (Fase 6, ADR 0039): el cuerpo femenino del Human Reference Atlas (CC BY
 * 4.0) en el visor, con el útero, los ovarios y sus vasos, y sus relaciones de FMA. Requiere
 * `import_bodyparts3d_body`, `import_z_anatomy`, `import_hra` e `import_fma_relations` (la CI los
 * ejecuta).
 */
const MODEL = 'Cuerpo femenino (Human Reference Atlas)';

/** Panel de la estructura seleccionada (columna derecha). */
const selection = (page: Page) =>
  page
    .locator('section, aside')
    .filter({ has: page.getByText('Quitar la selección') })
    .last();

test.describe('cuerpo femenino del Human Reference Atlas', () => {
  test('útero, ovarios y vasos uterinos con sus relaciones', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await test.step('carga el modelo con su licencia y su atribución', async () => {
      await page.goto('/viewer');
      const card = page.getByRole('listitem').filter({ hasText: MODEL });
      await expect(card.getByText('CC BY 4.0', { exact: true })).toBeVisible();
      await card.getByRole('link', { name: 'Abrir en el visor' }).click();
      await expect(page).toHaveURL(/\/viewer\/[0-9a-f-]{36}$/);
      await page.goto(`${page.url()}?calidad=baja`);
      await expect(page.getByText('Detalle: LOW')).toBeVisible({ timeout: 180_000 });
      await expect(page.getByText('523 de 523 estructuras')).toBeVisible();
      await expect(page.getByText(/3D Reference Organ Set for United, Female/)).toBeVisible();
    });

    await test.step('quitar la capa de la piel deja ver los órganos', async () => {
      await page.getByRole('tab', { name: 'Capas' }).click();
      await expect(page.getByRole('checkbox', { name: 'Órganos' })).toBeChecked();
      const withSkin = await stableCanvas(page);
      await page.getByRole('checkbox', { name: 'Piel' }).uncheck();
      await expectCanvasChanged(page, withSkin);
    });

    await test.step('el útero y sus partes', async () => {
      await page.getByRole('tab', { name: 'Estructuras' }).click();
      await page.getByLabel('Buscar estructura').fill('útero');
      const list = page.getByRole('tabpanel', { name: 'Estructuras' });
      for (const name of ['Cuello del útero', 'Fondo del útero', 'Ligamento ancho del útero']) {
        await expect(structureButton(list, name)).toBeVisible();
      }
      await structureButton(list, 'Cuerpo del útero').click();
      await expect(selectedHeading(page, 'Cuerpo del útero')).toBeVisible();
      await expect(
        selection(page).getByText('Estructura impar de la pelvis.', { exact: false }),
      ).toBeVisible();
    });

    await test.step('la arteria uterina, con su origen y lo que irriga (FMA)', async () => {
      await page.getByLabel('Buscar estructura').fill('arteria uterina');
      const list = page.getByRole('tabpanel', { name: 'Estructuras' });
      await structureButton(list, 'Arteria uterina').click();
      await expect(selectedHeading(page, 'Arteria uterina')).toBeVisible();
      const panel = selection(page);
      await expect(panel.getByText('Arteria par de la pelvis.', { exact: false })).toBeVisible();
      await expect(
        panel.getByText('División anterior de la arteria ilíaca interna', { exact: false }),
      ).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Vagina', exact: true })).toBeVisible();
    });

    await test.step('el ovario, par, y su ficha completa', async () => {
      await page.getByLabel('Buscar estructura').fill('ovario');
      const list = page.getByRole('tabpanel', { name: 'Estructuras' });
      await structureButton(list, 'Ovario').click();
      await expect(selectedHeading(page, 'Ovario')).toBeVisible();
      const panel = selection(page);
      await expect(panel.getByText('Izquierda, Derecha', { exact: true })).toBeVisible();
      await expect(panel.getByText('Estructura par de la pelvis.', { exact: false })).toBeVisible();
      await panel.getByRole('link', { name: 'Abrir la ficha completa' }).click();
      await expect(page.getByRole('heading', { name: 'Ovario', level: 1 })).toBeVisible();
      await expect(page.getByText(/^Pendiente de revisión académica/).first()).toBeVisible();
      await expect(page.getByText('FMA FMA7209')).toBeVisible();
    });

    expect(errors).toEqual([]);
  });
});
