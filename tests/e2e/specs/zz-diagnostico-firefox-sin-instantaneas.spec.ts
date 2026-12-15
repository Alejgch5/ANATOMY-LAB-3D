import AxeBuilder from '@axe-core/playwright';

import { expect, test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). En el navegador del ejecutor, axe
 * cierra el proceso de contenido de Firefox en /learning aunque espere a la red; un evaluate
 * trivial no, y un Firefox lanzado aparte supera axe. Se repite la auditoría con la traza en
 * otro modo (traza sin instantáneas). Solo en Firefox.
 */
test.use({ trace: { mode: 'on', screenshots: true, snapshots: false } });

test('diagnóstico: axe en /learning (traza sin instantáneas)', async ({ page, browserName }) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  await page.goto('/learning');
  await expect(page.getByRole('region', { name: 'Lecciones' })).toBeVisible();
  let outcome = 'ok';
  try {
    await new AxeBuilder({ page }).analyze();
  } catch (error) {
    outcome = `FALLO: ${String(error).split('\n')[0]}`;
  }
  console.log(`[diagnóstico firefox] traza sin instantáneas: ${outcome}`);
});
