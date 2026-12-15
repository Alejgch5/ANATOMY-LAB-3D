import AxeBuilder from '@axe-core/playwright';

import { expect, test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). En el navegador del ejecutor, axe
 * cierra el proceso de contenido de Firefox en /learning, aunque espere a la red; un evaluate
 * trivial no, y un Firefox lanzado aparte supera axe. Lo que queda activo en el ejecutor es la
 * traza: aquí se ejecuta la misma auditoría sin traza y con traza sin capturas de pantalla.
 */
for (const [label, trace] of [
  ['sin traza', 'off'],
  ['traza sin capturas', { mode: 'on', screenshots: false, snapshots: true }],
  ['traza sin instantáneas', { mode: 'on', screenshots: true, snapshots: false }],
] as const) {
  test.describe(`diagnóstico Firefox (${label})`, () => {
    test.use({ trace });
    test(`axe en /learning (${label})`, async ({ page, browserName }) => {
      test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
      await page.goto('/learning');
      await expect(page.getByRole('region', { name: 'Lecciones' })).toBeVisible();
      let outcome = 'ok';
      try {
        await new AxeBuilder({ page }).analyze();
      } catch (error) {
        outcome = `FALLO: ${String(error).split('\n')[0]}`;
      }
      console.log(`[diagnóstico firefox] ${label}: ${outcome}`);
    });
  });
}
