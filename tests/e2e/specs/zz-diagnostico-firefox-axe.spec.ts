import { createRequire } from 'node:module';

import type { Page } from '@playwright/test';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). Firefox cierra su proceso de contenido
 * al auditar /learning con axe (con ventana o sin ella, con cualquier preferencia de pintado);
 * un evaluate trivial no. Aquí se ejecuta axe por etapas dentro de la página para saber en cuál
 * se cierra: inyección, ejecución mínima con y sin precarga de las hojas de estilo, y la
 * auditoría completa sin precarga. Solo en Firefox.
 */
const require = createRequire(import.meta.url);
const axeSource: string = createRequire(require.resolve('@axe-core/playwright'))('axe-core').source;

declare global {
  interface Window {
    axe: { run: (context: Document, options: object) => Promise<{ violations: unknown[] }> };
  }
}

const STAGES: [string, (page: Page) => Promise<unknown>][] = [
  [
    'inyección de axe',
    async (page) => {
      await page.addScriptTag({ content: axeSource });
      return page.evaluate(() => typeof window.axe.run);
    },
  ],
  [
    'html-has-lang sin precarga',
    async (page) => {
      await page.addScriptTag({ content: axeSource });
      return page.evaluate(async () => {
        const result = await window.axe.run(document, {
          runOnly: ['html-has-lang'],
          preload: false,
        });
        return result.violations.length;
      });
    },
  ],
  [
    'html-has-lang con precarga',
    async (page) => {
      await page.addScriptTag({ content: axeSource });
      return page.evaluate(async () => {
        const result = await window.axe.run(document, { runOnly: ['html-has-lang'] });
        return result.violations.length;
      });
    },
  ],
  [
    'WCAG A y AA sin precarga',
    async (page) => {
      await page.addScriptTag({ content: axeSource });
      return page.evaluate(async () => {
        const result = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          preload: false,
        });
        return result.violations.length;
      });
    },
  ],
];

test('diagnóstico: etapas de axe en /learning', async ({ browser, browserName }) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(300_000);
  const baseURL = test.info().project.use.baseURL;
  for (const [label, stage] of STAGES) {
    const context = await browser.newContext({ baseURL, locale: 'es-ES' });
    const page = await context.newPage();
    let outcome: string;
    try {
      await page.goto('/learning');
      await page.getByRole('region', { name: 'Lecciones' }).getByRole('article').first().waitFor();
      outcome = `ok (${JSON.stringify(await stage(page)) ?? 'sin valor'})`;
    } catch (error) {
      outcome = `FALLO: ${String(error).split('\n')[0]}`;
    } finally {
      await context.close().catch(() => undefined);
    }
    console.log(`[diagnóstico firefox] ${label}: ${outcome}`);
  }
});
