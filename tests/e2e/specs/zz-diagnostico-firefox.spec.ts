import { createRequire } from 'node:module';

import AxeBuilder from '@axe-core/playwright';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo): en la CI, la auditoría de axe de
 * /learning cierra el proceso de contenido de Firefox (SIGSEGV) y ninguna otra página. Se
 * ejecuta axe por zonas de la página y regla a regla, cada vez en una página nueva, y se imprime
 * qué combinación cierra Firefox. Solo en Firefox.
 */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
// axe-core llega con @axe-core/playwright (no es una dependencia directa de las E2E).
const require = createRequire(import.meta.url);
const axe = createRequire(require.resolve('@axe-core/playwright'))('axe-core') as {
  getRules(tags: string[]): { ruleId: string }[];
};

test('diagnóstico: qué parte de /learning y qué regla de axe cierran Firefox', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(900_000);
  const baseURL = test.info().project.use.baseURL;
  const lines: string[] = [];

  async function attempt(label: string, configure: (builder: AxeBuilder) => AxeBuilder) {
    const context = await browser.newContext({ baseURL, locale: 'es-ES' });
    const page = await context.newPage();
    let crashed = false;
    page.on('crash', () => (crashed = true));
    try {
      await page.goto('/learning');
      await page.getByRole('region', { name: 'Lecciones' }).waitFor();
      await configure(new AxeBuilder({ page })).analyze();
      lines.push(`ok     ${label}`);
    } catch (error) {
      lines.push(`FALLO  ${label}${crashed ? ' (cierre)' : ''}: ${String(error).split('\n')[0]}`);
    } finally {
      await context.close().catch(() => undefined);
    }
  }

  await attempt('página completa', (builder) => builder.withTags(WCAG_TAGS));
  for (const selector of [
    'header',
    'main header',
    'main form',
    'main section section',
    'main ul',
    'main li:first-child',
    'footer',
  ]) {
    await attempt(`zona ${selector}`, (builder) => builder.withTags(WCAG_TAGS).include(selector));
  }
  const rules = axe
    .getRules(WCAG_TAGS)
    .map((rule) => rule.ruleId)
    .sort();
  for (const rule of rules) {
    await attempt(`regla ${rule}`, (builder) => builder.withRules([rule]));
  }
  console.log(`\n--- Diagnóstico de Firefox en /learning\n${lines.join('\n')}\n`);
});
