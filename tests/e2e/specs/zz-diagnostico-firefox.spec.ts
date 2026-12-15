import AxeBuilder from '@axe-core/playwright';
import { firefox, type Page } from '@playwright/test';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). En la CI, el proceso de contenido de
 * Firefox se cierra (SIGSEGV) en la auditoría de axe de /learning, se quite la parte del DOM
 * que se quite. Aquí se separa si basta con un evaluate trivial y si influye el autorrelleno
 * de formularios de Firefox (el registro muestra errores de su actor FormHandler). Cada
 * resultado se imprime al momento. Solo en Firefox.
 */
const AUTOFILL_OFF = {
  'signon.rememberSignons': false,
  'signon.autofillForms': false,
  'browser.formfill.enable': false,
  'extensions.formautofill.addresses.enabled': false,
  'extensions.formautofill.creditCards.enabled': false,
};
const STEPS: [string, string, (page: Page) => Promise<unknown>][] = [
  ['/', 'axe', (page) => new AxeBuilder({ page }).analyze()],
  ['/learning', 'evaluate trivial', (page) => page.evaluate(() => 1)],
  [
    '/learning',
    'evaluate del DOM',
    (page) => page.evaluate(() => document.querySelectorAll('*').length),
  ],
  ['/learning', 'axe', (page) => new AxeBuilder({ page }).analyze()],
  ['/learning', 'axe (segunda vez)', (page) => new AxeBuilder({ page }).analyze()],
];

test('diagnóstico: evaluate, axe y autorrelleno de Firefox en /learning', async ({
  browserName,
}) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(300_000);
  const baseURL = test.info().project.use.baseURL;
  for (const [prefsLabel, prefs] of [
    ['preferencias por defecto', {}],
    ['sin autorrelleno', AUTOFILL_OFF],
  ] as const) {
    const browser = await firefox.launch({
      headless: !process.env.E2E_HEADED,
      firefoxUserPrefs: { 'webgl.force-enabled': true, ...prefs },
    });
    for (const [path, label, step] of STEPS) {
      const context = await browser.newContext({ baseURL, locale: 'es-ES' });
      const page = await context.newPage();
      let crashed = false;
      page.on('crash', () => (crashed = true));
      let outcome: string;
      try {
        await page.goto(path);
        await page.getByRole('main').waitFor({ timeout: 15_000 });
        await page.waitForTimeout(500);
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
      console.log(`[diagnóstico firefox] ${prefsLabel} · ${path} · ${label}: ${outcome}`);
    }
    await browser.close();
  }
});
