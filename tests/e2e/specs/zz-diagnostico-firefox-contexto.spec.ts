import AxeBuilder from '@axe-core/playwright';
import { type BrowserContextOptions, devices, firefox } from '@playwright/test';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). axe cierra el proceso de contenido de
 * Firefox en /learning en el navegador del ejecutor, con traza o sin ella; un Firefox lanzado
 * aparte con un contexto simple lo supera. Aquí se prueba, en un Firefox lanzado aparte, cada
 * opción de emulación del perfil «Desktop Firefox» por separado. Solo en Firefox.
 */
const DESKTOP = devices['Desktop Firefox'];
const VARIANTS: [string, BrowserContextOptions][] = [
  ['contexto simple', {}],
  ['perfil Desktop Firefox completo', { ...DESKTOP }],
  ['solo deviceScaleFactor', { deviceScaleFactor: DESKTOP.deviceScaleFactor }],
  ['solo userAgent', { userAgent: DESKTOP.userAgent }],
  ['solo viewport', { viewport: DESKTOP.viewport }],
  ['solo isMobile y hasTouch', { isMobile: DESKTOP.isMobile, hasTouch: DESKTOP.hasTouch }],
];

test('diagnóstico: opciones de contexto de Firefox y axe en /learning', async ({ browserName }) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(300_000);
  const baseURL = test.info().project.use.baseURL;
  const browser = await firefox.launch({
    headless: !process.env.E2E_HEADED,
    firefoxUserPrefs: { 'webgl.force-enabled': true },
  });
  for (const [label, options] of VARIANTS) {
    const { defaultBrowserType: _ignored, ...contextOptions } = options as BrowserContextOptions & {
      defaultBrowserType?: string;
    };
    const context = await browser.newContext({ ...contextOptions, baseURL, locale: 'es-ES' });
    const page = await context.newPage();
    let outcome = 'ok';
    try {
      await page.goto('/learning');
      await page.getByRole('region', { name: 'Lecciones' }).waitFor({ timeout: 15_000 });
      await new AxeBuilder({ page }).analyze();
    } catch (error) {
      outcome = `FALLO: ${String(error).split('\n')[0]}`;
    } finally {
      await context.close().catch(() => undefined);
    }
    console.log(`[diagnóstico firefox] ${label}: ${outcome}`);
  }
  await browser.close();
});
