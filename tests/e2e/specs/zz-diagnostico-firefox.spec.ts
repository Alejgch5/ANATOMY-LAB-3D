import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). En el navegador del ejecutor, Firefox
 * cierra el proceso de contenido si se evalúa algo en /learning nada más aparecer la lista;
 * un Firefox lanzado aparte, que esperó 500 ms, no. Aquí se comprueba el tiempo de espera en
 * el propio navegador del ejecutor. Cada resultado se imprime al momento. Solo en Firefox.
 */
const VARIANTS: [string, (page: Page) => Promise<void>, (page: Page) => Promise<unknown>][] = [
  ['evaluate al aparecer la lista', async () => undefined, (page) => page.evaluate(() => 1)],
  ['evaluate tras 500 ms', (page) => page.waitForTimeout(500), (page) => page.evaluate(() => 1)],
  [
    'evaluate tras networkidle',
    (page) => page.waitForLoadState('networkidle'),
    (page) => page.evaluate(() => 1),
  ],
  [
    'axe tras networkidle',
    (page) => page.waitForLoadState('networkidle'),
    (page) => new AxeBuilder({ page }).analyze(),
  ],
  [
    'axe tras 2 s',
    (page) => page.waitForTimeout(2000),
    (page) => new AxeBuilder({ page }).analyze(),
  ],
];

test('diagnóstico: tiempo de espera antes de evaluar en /learning', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(240_000);
  const baseURL = test.info().project.use.baseURL;
  for (const [label, wait, step] of VARIANTS) {
    const context = await browser.newContext({ baseURL, locale: 'es-ES' });
    const page = await context.newPage();
    let crashed = false;
    page.on('crash', () => (crashed = true));
    let outcome: string;
    try {
      await page.goto('/learning');
      await page.getByRole('region', { name: 'Lecciones' }).waitFor({ timeout: 15_000 });
      await wait(page);
      await Promise.race([
        step(page),
        new Promise((_, reject) => setTimeout(() => reject(new Error('más de 25 s')), 25_000)),
      ]);
      outcome = 'ok';
    } catch (error) {
      outcome = `FALLO${crashed ? ' (cierre)' : ''}: ${String(error).split('\n')[0]}`;
    } finally {
      await context.close().catch(() => undefined);
    }
    console.log(`[diagnóstico firefox] ${label}: ${outcome}`);
  }
});
