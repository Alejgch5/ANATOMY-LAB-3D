import AxeBuilder from '@axe-core/playwright';
import { firefox, type LaunchOptions } from '@playwright/test';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). axe cierra el proceso de contenido de
 * Firefox en /learning en la CI (Xvfb, Mesa, Firefox con ventana), también en un Firefox lanzado
 * aparte con un contexto simple, en cuanto la lista de actividades está pintada. Aquí se compara
 * sin ventana y con ventana, y con ventana cambiando una sola preferencia de pintado o de
 * accesibilidad. Solo en Firefox.
 */
const BASE = { 'webgl.force-enabled': true };
const VARIANTS: [string, LaunchOptions][] = [
  ['sin ventana', { headless: true, firefoxUserPrefs: BASE }],
  ['con ventana', { headless: false, firefoxUserPrefs: BASE }],
  [
    'con ventana y WebRender por software',
    { headless: false, firefoxUserPrefs: { ...BASE, 'gfx.webrender.software': true } },
  ],
  [
    'con ventana y sin aceleración de capas',
    { headless: false, firefoxUserPrefs: { ...BASE, 'layers.acceleration.disabled': true } },
  ],
  [
    'con ventana y sin motor de accesibilidad',
    { headless: false, firefoxUserPrefs: { ...BASE, 'accessibility.force_disabled': 1 } },
  ],
];

test('diagnóstico: pintado de Firefox y axe en /learning', async ({ browserName }) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(300_000);
  const baseURL = test.info().project.use.baseURL;
  for (const [label, options] of VARIANTS) {
    if (!options.headless && !process.env.E2E_HEADED) continue;
    const browser = await firefox.launch(options);
    let outcome = 'ok';
    try {
      const context = await browser.newContext({ baseURL, locale: 'es-ES' });
      const page = await context.newPage();
      await page.goto('/learning');
      await page.getByRole('region', { name: 'Lecciones' }).getByRole('article').first().waitFor();
      await new AxeBuilder({ page }).analyze();
    } catch (error) {
      outcome = `FALLO: ${String(error).split('\n')[0]}`;
    } finally {
      await browser.close().catch(() => undefined);
    }
    console.log(`[diagnóstico firefox] ${label}: ${outcome}`);
  }
});
