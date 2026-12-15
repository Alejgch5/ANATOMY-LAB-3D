import AxeBuilder from '@axe-core/playwright';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo): en la CI, la auditoría de axe de
 * /learning cierra el proceso de contenido de Firefox (SIGSEGV) con cualquier regla. Se quitan
 * partes del DOM antes de ejecutar axe, cada vez en una página nueva, y se imprime al momento
 * qué variante cierra Firefox. Solo en Firefox.
 */
const VARIANTS: [string, string[]][] = [
  ['completa', []],
  ['sin el formulario de filtros', ['main form']],
  ['sin las listas de tarjetas', ['main ul']],
  ['sin la cabecera del sitio', ['body > div header:first-of-type']],
  ['sin el pie', ['footer']],
  ['sin las marcas FICTICIO', ['article span[title]']],
  ['sin los resúmenes', ['article p']],
  ['solo el main', ['header', 'footer', 'nav']],
  ['sin los select', ['select']],
  ['sin el campo de búsqueda', ['input[type="search"]']],
];

test('diagnóstico: qué parte de /learning cierra Firefox con axe', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(420_000);
  const baseURL = test.info().project.use.baseURL;
  for (const [label, selectors] of VARIANTS) {
    const context = await browser.newContext({ baseURL, locale: 'es-ES' });
    const page = await context.newPage();
    let crashed = false;
    page.on('crash', () => (crashed = true));
    let outcome: string;
    try {
      await page.goto('/learning');
      await page.getByRole('region', { name: 'Lecciones' }).waitFor({ timeout: 15_000 });
      await page.evaluate((list) => {
        for (const selector of list) document.querySelectorAll(selector).forEach((n) => n.remove());
      }, selectors);
      await Promise.race([
        new AxeBuilder({ page }).analyze(),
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
