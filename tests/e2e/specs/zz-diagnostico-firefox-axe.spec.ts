import { createRequire } from 'node:module';

import type { Browser, Page } from '@playwright/test';

import { test } from '../support/fixtures';

/**
 * DIAGNÓSTICO TEMPORAL (se borra al corregir el fallo). Firefox cierra su proceso de contenido
 * (SIGSEGV) al auditar /learning con axe. El diagnóstico regla por regla mostró que lo provocan
 * las cinco reglas que calculan el nombre accesible de la <section aria-labelledby> de las
 * lecciones (aria-allowed-attr, aria-conditional-attr, aria-prohibited-attr,
 * label-content-name-mismatch y nested-interactive) y que axe-core 4.14 resuelve aria-labelledby
 * con la API de reflexión de elementos (element.ariaLabelledByElements). Aquí se comprueba, cada
 * paso en un contexto nuevo, si leer esa propiedad basta para cerrar Firefox y si la auditoría
 * completa pasa cuando la página no ofrece la API. Solo en Firefox.
 */
const require = createRequire(import.meta.url);
const axeSource: string = createRequire(require.resolve('@axe-core/playwright'))('axe-core').source;

declare global {
  interface Window {
    axe: { run: (context: unknown, options: object) => Promise<{ violations: unknown[] }> };
  }
}

const REFLECTION = [
  'ariaActiveDescendantElement',
  'ariaControlsElements',
  'ariaDescribedByElements',
  'ariaDetailsElements',
  'ariaErrorMessageElements',
  'ariaFlowToElements',
  'ariaLabelledByElements',
  'ariaOwnsElements',
  'ariaActionsElements',
];

type Check = {
  label: string;
  path: string;
  ready: string;
  withoutReflection?: boolean;
  run: (page: Page) => Promise<unknown>;
};

/** Lee ariaLabelledByElements del primer elemento que cumple el selector. */
const reflected = (selector: string) => (page: Page) =>
  page.evaluate((target) => {
    const element = document.querySelector(target);
    if (!element) return 'sin elemento';
    if (!('ariaLabelledByElements' in element)) return 'sin API';
    const value = Reflect.get(element, 'ariaLabelledByElements') as Element[] | null;
    return { ids: element.getAttribute('aria-labelledby'), refs: value?.map((ref) => ref.id) };
  }, selector);

/** Inserta una sección con el id dado y lee su ariaLabelledByElements. */
const inserted = (id: string) => (page: Page) =>
  page.evaluate((value) => {
    const section = document.createElement('section');
    const heading = document.createElement('h2');
    heading.id = value;
    heading.textContent = 'Diagnóstico';
    section.setAttribute('aria-labelledby', value);
    section.append(heading);
    document.body.append(section);
    const refs = Reflect.get(section, 'ariaLabelledByElements') as Element[] | null;
    return refs?.map((ref) => ref.id);
  }, id);

const audit = async (page: Page) => {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return `${result.violations.length} infracciones`;
  });
};

const LEARNING = 'learning';
const CHECKS: Check[] = [
  {
    label: 'getAttribute(aria-labelledby) de la sección de lecciones',
    path: '/learning',
    ready: LEARNING,
    run: (page) =>
      page.evaluate(() =>
        document.querySelector('section[aria-labelledby]')?.getAttribute('aria-labelledby'),
      ),
  },
  {
    label: 'ariaLabelledByElements de la sección de lecciones (id de useId)',
    path: '/learning',
    ready: LEARNING,
    run: reflected('section[aria-labelledby]'),
  },
  {
    label: 'ariaLabelledByElements de una sección del atlas (id fijo)',
    path: '/atlas',
    ready: 'atlas',
    run: reflected('section[aria-labelledby]'),
  },
  {
    label: 'ariaLabelledByElements del panel de la biblioteca (id de useId)',
    path: '/library',
    ready: 'library',
    run: reflected('[role="tabpanel"][aria-labelledby]'),
  },
  {
    label: 'ariaLabelledByElements de una sección nueva con id «diagnostico-fijo»',
    path: '/learning',
    ready: LEARNING,
    run: inserted('diagnostico-fijo'),
  },
  {
    label: 'ariaLabelledByElements de una sección nueva con id «_r_9_-X»',
    path: '/learning',
    ready: LEARNING,
    run: inserted('_r_9_-X'),
  },
  {
    label: 'auditoría WCAG A y AA de /learning sin la API de reflexión',
    path: '/learning',
    ready: LEARNING,
    withoutReflection: true,
    run: audit,
  },
];

async function ready(page: Page, which: string) {
  if (which === LEARNING) {
    await page.getByRole('region', { name: 'Lecciones' }).getByRole('article').first().waitFor();
  } else if (which === 'atlas') {
    await page.getByRole('heading', { name: 'Atlas anatómico', level: 1 }).waitFor();
  } else {
    await page.getByText(/\d+ términos?$/).waitFor();
  }
  await page.waitForLoadState('networkidle');
}

async function runCheck(browser: Browser, check: Check): Promise<string> {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    locale: 'es-ES',
  });
  try {
    if (check.withoutReflection) {
      await context.addInitScript((properties) => {
        for (const property of properties) Reflect.deleteProperty(Element.prototype, property);
      }, REFLECTION);
    }
    const page = await context.newPage();
    await page.goto(check.path);
    await ready(page, check.ready);
    return `ok (${JSON.stringify(await check.run(page)) ?? 'sin valor'})`;
  } catch (error) {
    return `FALLO: ${String(error).split('\n')[0]}`;
  } finally {
    await context.close().catch(() => undefined);
  }
}

test('diagnóstico: reflexión de elementos ARIA en Firefox', async ({ browser, browserName }) => {
  test.skip(browserName !== 'firefox', 'Solo se diagnostica Firefox');
  test.setTimeout(5 * 60_000);
  for (const check of CHECKS) {
    console.log(`[diagnóstico firefox] ${check.label}: ${await runCheck(browser, check)}`);
  }
});
