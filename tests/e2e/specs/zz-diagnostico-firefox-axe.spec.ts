import { createRequire } from 'node:module';

import type { Browser, Page } from '@playwright/test';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). Firefox cierra su proceso de contenido
 * (SIGSEGV) al auditar /learning con axe. El diagnóstico anterior mostró que la inyección de axe
 * y una regla suelta (con y sin precarga) funcionan y que la auditoría WCAG A y AA completa no.
 * Aquí se ejecuta cada regla por separado para saber cuál lo provoca y, para cada una, se baja
 * por el árbol del DOM hasta el elemento más pequeño cuya auditoría lo provoca. Solo en Firefox.
 */
const require = createRequire(import.meta.url);
const axeSource: string = createRequire(require.resolve('@axe-core/playwright'))('axe-core').source;
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const BUDGET_MS = 12 * 60_000;

declare global {
  interface Window {
    axe: {
      run: (context: unknown, options: object) => Promise<{ violations: unknown[] }>;
      getRules: (tags: string[]) => { ruleId: string }[];
    };
  }
}

const log = (message: string) => console.log(`[diagnóstico firefox] ${message}`);

/** /learning asentada, en un contexto nuevo, con axe inyectado. */
async function openLearning(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    locale: 'es-ES',
  });
  const page = await context.newPage();
  await page.goto('/learning');
  await page.getByRole('region', { name: 'Lecciones' }).getByRole('article').first().waitFor();
  await page.waitForLoadState('networkidle');
  await page.addScriptTag({ content: axeSource });
  return page;
}

/** Ejecuta una regla (en todo el documento o solo en un elemento): «ok», «cierre» o el error. */
async function runRule(page: Page, rule: string, scope = ''): Promise<string> {
  try {
    await page.evaluate(
      async ([id, selector]) => {
        await window.axe.run(selector ? { include: [[selector]] } : document, {
          runOnly: [id],
          preload: false,
        });
      },
      [rule, scope] as const,
    );
    return 'ok';
  } catch (error) {
    const message = String(error).split('\n')[0] ?? '';
    return /crash|closed/i.test(message) ? 'cierre' : message;
  }
}

async function closePage(page: Page) {
  await page
    .context()
    .close()
    .catch(() => undefined);
}

/** ¿Cierra la página la regla auditando solo ese elemento? (página nueva en cada intento) */
async function closesIn(browser: Browser, rule: string, selector: string): Promise<boolean> {
  const page = await openLearning(browser);
  try {
    return (await runRule(page, rule, selector)) === 'cierre';
  } finally {
    await closePage(page);
  }
}

/** Baja desde body hasta el elemento más pequeño cuya auditoría con la regla cierra la página. */
async function locate(browser: Browser, rule: string, deadline: number): Promise<string> {
  let current = 'body';
  while (Date.now() < deadline) {
    const page = await openLearning(browser);
    const children = await page.evaluate(
      (parent) =>
        Array.from(
          document.querySelector(parent)?.children ?? [],
          (_, index) => `${parent} > :nth-child(${index + 1})`,
        ),
      current,
    );
    await closePage(page);
    let next: string | undefined;
    for (const child of children) {
      if (Date.now() >= deadline) break;
      if (await closesIn(browser, rule, child)) {
        next = child;
        break;
      }
    }
    if (!next) return current;
    log(`  ${rule}: se cierra dentro de ${next}`);
    current = next;
  }
  log(`  ${rule}: sin tiempo para seguir bajando`);
  return current;
}

/** Descripción del elemento (sin auditar): HTML, texto y estilos que suelen importar. */
async function describe(browser: Browser, selector: string): Promise<string> {
  const page = await openLearning(browser);
  try {
    return await page.evaluate((target) => {
      const element = document.querySelector(target);
      if (!element) return 'no encontrado';
      const style = getComputedStyle(element);
      const keys = [
        'display',
        'position',
        'overflow',
        'textOverflow',
        'whiteSpace',
        'webkitLineClamp',
        'transform',
        'filter',
        'opacity',
        'zIndex',
        'contentVisibility',
        'appearance',
      ] as const;
      return JSON.stringify({
        html: element.outerHTML.slice(0, 2000),
        rect: element.getBoundingClientRect().toJSON(),
        style: Object.fromEntries(keys.map((key) => [key, style[key]])),
      });
    }, selector);
  } finally {
    await closePage(page);
  }
}

test('diagnóstico: regla de axe que cierra Firefox en /learning', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(15 * 60_000);
  const deadline = Date.now() + BUDGET_MS;

  let page = await openLearning(browser);
  const rules = await page.evaluate(
    (tags) => window.axe.getRules(tags).map((rule) => rule.ruleId),
    WCAG_TAGS,
  );
  log(`${rules.length} reglas: ${rules.join(', ')}`);
  const closing: string[] = [];
  for (const rule of rules) {
    const outcome = await runRule(page, rule);
    if (outcome === 'ok') continue;
    log(`regla ${rule}: ${outcome}`);
    if (outcome === 'cierre') {
      closing.push(rule);
      await closePage(page);
      page = await openLearning(browser);
    }
  }
  await closePage(page);
  log(`reglas que cierran la página: ${closing.join(', ') || 'ninguna por separado'}`);

  for (const rule of closing) {
    const element = await locate(browser, rule, deadline);
    log(`${rule}: elemento ${element}`);
    log(`${rule}: ${await describe(browser, element)}`);
  }
});
