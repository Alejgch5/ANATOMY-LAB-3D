import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';

/**
 * Auditoría automática de accesibilidad (axe-core) de las pantallas principales, con las reglas
 * de WCAG 2.0 y 2.1 de nivel A y AA, en los dos temas. Una auditoría automática no sustituye la
 * revisión con lectores de pantalla: detecta, por ejemplo, contraste insuficiente, controles sin
 * nombre o roles mal anidados.
 */

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Firefox 159 (el de Playwright 1.65) cierra el proceso de contenido (SIGSEGV) al leer
 * element.ariaLabelledByElements de la <section aria-labelledby> de /learning, y axe-core 4.14
 * resuelve las referencias ARIA con esa API de reflexión de elementos (diagnóstico en
 * docs/TESTING.md). La aplicación no usa esa API; sin ella, axe resuelve las mismas referencias
 * desde los atributos (aria-labelledby, aria-controls...), como en los navegadores que no la
 * tienen, y la auditoría comprueba lo mismo. Solo en Firefox.
 */
const ARIA_ELEMENT_REFLECTION = [
  'ariaActionsElements',
  'ariaActiveDescendantElement',
  'ariaControlsElements',
  'ariaDescribedByElements',
  'ariaDetailsElements',
  'ariaErrorMessageElements',
  'ariaFlowToElements',
  'ariaLabelledByElements',
  'ariaOwnsElements',
];

test.beforeEach(async ({ page, browserName }) => {
  if (browserName !== 'firefox') return;
  await page.addInitScript((properties) => {
    for (const property of properties) Reflect.deleteProperty(Element.prototype, property);
  }, ARIA_ELEMENT_REFLECTION);
});

async function audit(page: Page, label: string) {
  // Se audita la página ya asentada: sin peticiones en curso (consultas de datos, progreso).
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const violations = results.violations.map((violation) => ({
    regla: violation.id,
    impacto: violation.impact,
    descripcion: violation.help,
    elementos: violation.nodes.slice(0, 5).map((node) => node.target.join(' ')),
  }));
  expect(violations, `${label}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
}

/** Abre la ruta con el tema elegido (preferencia guardada, como la deja la interfaz). */
async function open(page: Page, path: string, theme: 'dark' | 'light') {
  await page.addInitScript((value) => {
    localStorage.setItem(
      'alab-preferences',
      JSON.stringify({ state: { theme: value, locale: 'es' }, version: 1 }),
    );
  }, theme);
  await page.goto(path);
}

const PUBLIC_PAGES: { path: string; ready: (page: Page) => Promise<void> }[] = [
  {
    path: '/',
    ready: (page) => expect(page.getByRole('heading', { level: 1 })).toBeVisible(),
  },
  {
    path: '/atlas',
    ready: (page) =>
      expect(page.getByRole('heading', { name: 'Atlas anatómico', level: 1 })).toBeVisible(),
  },
  {
    path: '/learning',
    ready: (page) => expect(page.getByRole('region', { name: 'Lecciones' })).toBeVisible(),
  },
  {
    path: '/learning/dissections/ficticio-diseccion-brazo',
    ready: (page) =>
      expect(
        page.getByRole('heading', { name: '[FICTICIO] Disección de ejemplo del brazo' }),
      ).toBeVisible(),
  },
  {
    path: '/library',
    ready: (page) => expect(page.getByText(/\d+ términos?$/)).toBeVisible(),
  },
  {
    path: '/library?seccion=images',
    ready: (page) => expect(page.getByRole('img', { name: /Esquema geométrico/ })).toBeVisible(),
  },
  {
    path: '/library?seccion=bibliography',
    ready: (page) =>
      expect(page.getByRole('button', { name: 'Ver dónde se cita' }).first()).toBeVisible(),
  },
  {
    path: '/login',
    ready: (page) => expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible(),
  },
  {
    path: '/register',
    ready: (page) => expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeVisible(),
  },
  {
    path: '/forgot-password',
    ready: (page) => expect(page.getByRole('button', { name: 'Enviar el enlace' })).toBeVisible(),
  },
  {
    path: '/reset-password?token=sin-valor',
    ready: (page) =>
      expect(page.getByRole('button', { name: 'Cambiar la contraseña' })).toBeVisible(),
  },
  {
    path: '/settings',
    ready: (page) =>
      expect(page.getByRole('heading', { name: 'Configuración', level: 1 })).toBeVisible(),
  },
  {
    path: '/viewer',
    ready: (page) => expect(page.getByRole('heading', { level: 1 })).toBeVisible(),
  },
  {
    path: '/evaluations',
    ready: (page) =>
      expect(
        page.getByRole('button', { name: /^Empezar/ }).or(page.getByText(/Inicia sesión/)),
      ).toBeVisible(),
  },
  // Planes (Fase 9) y la muestra de una actividad Plus sin el plan.
  {
    path: '/plans',
    ready: (page) => expect(page.getByRole('heading', { name: 'Plus', level: 2 })).toBeVisible(),
  },
  {
    path: '/learning/lessons/ficticio-leccion-capas',
    ready: (page) => expect(page.getByText('Del plan Plus', { exact: true })).toBeVisible(),
  },
];

for (const theme of ['dark', 'light'] as const) {
  test.describe(`accesibilidad (tema ${theme === 'dark' ? 'oscuro' : 'claro'})`, () => {
    for (const { path, ready } of PUBLIC_PAGES) {
      test(`sin infracciones de WCAG A y AA en ${path}`, async ({ page }) => {
        await open(page, path, theme);
        await ready(page);
        await audit(page, path);
      });
    }

    test('sin infracciones en la ficha de una estructura y en la guía del visor', async ({
      page,
      request,
    }) => {
      const search = await request.get('/api/v1/anatomy/structures/?search=nervio%20de%20ejemplo');
      const [nerve] = (await search.json()).results as { id: string }[];
      if (!nerve) throw new Error('Faltan los datos ficticios (seed_fictitious_content)');
      await open(page, `/atlas/structures/${nerve.id}`, theme);
      await expect(page.getByRole('heading', { name: 'Aprende más' })).toBeVisible();
      await audit(page, 'ficha del nervio');

      await page.goto('/learning/dissections/ficticio-diseccion-brazo');
      await page.getByRole('link', { name: 'Empezar en el visor 3D' }).click();
      await expect(page.getByText(/^Detalle: (LOW|MEDIUM|HIGH)$/)).toBeVisible({
        timeout: 30_000,
      });
      await expect(
        page.getByRole('region', { name: 'Guía de la actividad' }).getByRole('progressbar'),
      ).toBeVisible();
      await audit(page, 'visor con la guía');
    });
  });
}

test('sin infracciones en el panel, «Mi progreso» y la configuración (con sesión)', async ({
  page,
}) => {
  const email = `e2e.accesibilidad.${Date.now()}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Nombre', { exact: true }).fill('Accesible');
  await page.getByLabel('Apellidos', { exact: true }).fill('Extremo');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill('Ficticia-Segura-2026!');
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill('Ficticia-Segura-2026!');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText(/Todavía no has verificado tu correo/)).toBeVisible();
  await audit(page, 'panel');

  await page
    .getByRole('navigation', { name: 'Navegación principal' })
    .getByRole('link', { name: 'Mi progreso' })
    .click();
  await expect(page.getByRole('heading', { name: 'Te recomendamos' })).toBeVisible();
  await audit(page, 'mi progreso');

  await page.getByRole('link', { name: 'Configuración' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta' })).toBeVisible();
  await audit(page, 'configuración con sesión');

  // Laboratorio de evaluación: práctica libre, una pregunta corregida y estadísticas.
  await page.goto('/evaluations');
  await expect(page.getByRole('heading', { name: 'Práctica libre' })).toBeVisible();
  await audit(page, 'laboratorio de evaluación con sesión');
  await page.getByLabel('Número de preguntas').fill('2');
  await page.getByRole('button', { name: 'Empezar la práctica' }).click();
  await expect(page).toHaveURL(/\/evaluations\/attempts\//);
  await page.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Responder' }).click();
  await expect(page.getByTestId('question-feedback')).toBeVisible();
  await audit(page, 'pregunta corregida');
  await page.goto('/evaluations/statistics');
  await expect(page.getByRole('heading', { name: 'Por tipo de pregunta' })).toBeVisible();
  await audit(page, 'estadísticas de evaluación');

  // Planes y suscripciones (Fase 9): mi plan (Free) y la página del pago simulado.
  await page.goto('/app/subscription');
  await expect(page.getByTestId('my-plan')).toHaveText('Free');
  await audit(page, 'mi plan');
  await page.goto('/plans');
  await page.getByRole('button', { name: 'Hazte Plus' }).click();
  await expect(page.getByRole('button', { name: 'Simular un pago correcto' })).toBeVisible();
  await audit(page, 'pago simulado');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('Has cancelado el pago: no se ha cobrado nada.')).toBeVisible();
});

test('sin infracciones en la plataforma universitaria: cursos, panel docente y administración', async ({
  page,
}) => {
  test.setTimeout(150_000);
  // Cuentas FICTICIAS de seed_fictitious_institution (la CI fija su contraseña).
  const login = async (email: string) => {
    await page.goto('/login');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill('Ficticia-Segura-2026!');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL('/app');
  };
  const logout = async () => {
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
  };
  const myCourses = () =>
    page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Mis cursos' })
      .click();
  const course = '[FICTICIO] Anatomía del miembro superior';

  await login('admin.universidad@example.com');
  await myCourses();
  await expect(page.getByRole('heading', { name: 'Crear un curso' })).toBeVisible();
  await audit(page, 'mis cursos');
  await page.getByRole('link', { name: 'Administrar [FICTICIO] Universidad de Ejemplo' }).click();
  await expect(page.getByText(/^\d+ miembros?$/)).toBeVisible();
  await audit(page, 'miembros de la institución');
  await page.getByRole('tab', { name: 'Invitaciones' }).click();
  await expect(page.getByRole('heading', { name: 'Invitaciones enviadas' })).toBeVisible();
  await audit(page, 'invitaciones de la institución');
  await page.getByRole('tab', { name: 'Cursos' }).click();
  await expect(page.getByRole('link', { name: course })).toBeVisible();
  await audit(page, 'cursos de la institución');
  await page.getByRole('tab', { name: 'Estadísticas' }).click();
  await expect(page.getByRole('heading', { name: 'Por curso' })).toBeVisible();
  await audit(page, 'estadísticas de la institución');
  await logout();

  await login('docente.universidad@example.com');
  await myCourses();
  await page.getByRole('link', { name: course }).click();
  await expect(page.getByRole('heading', { name: '[FICTICIO] Bloque 1: el brazo' })).toBeVisible();
  await audit(page, 'contenido del curso (docente)');
  const tabs: [string, (p: Page) => Promise<void>][] = [
    [
      'Estudiantes y grupos',
      (p) => expect(p.getByText('estudiante.universidad@example.com')).toBeVisible(),
    ],
    [
      'Calificaciones',
      (p) =>
        expect(p.getByRole('table', { name: 'Calificaciones de los estudiantes' })).toBeVisible(),
    ],
    ['Estadísticas', (p) => expect(p.getByText(/en el curso$/)).toBeVisible()],
    ['Ajustes', (p) => expect(p.getByRole('heading', { name: 'Datos del curso' })).toBeVisible()],
  ];
  for (const [tab, ready] of tabs) {
    await page.getByRole('tab', { name: tab }).click();
    await ready(page);
    await audit(page, `${tab} (docente)`);
  }
  await logout();

  await login('estudiante.universidad@example.com');
  await myCourses();
  await page.getByRole('link', { name: course }).click();
  await expect(page.getByRole('button', { name: 'Salir del curso' })).toBeVisible();
  await audit(page, 'curso (estudiante)');
});
