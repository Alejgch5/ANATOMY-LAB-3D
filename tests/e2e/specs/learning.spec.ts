import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';
import { expectCanvasChanged, stableCanvas, structureButton } from '../support/viewer';

/**
 * Plataforma académica de la Fase 5 sobre el contenido FICTICIO de
 * `python manage.py seed_fictitious_content`: catálogo, actividad legible sin 3D, biblioteca,
 * guía paso a paso en el visor (WebGL real, SwiftShader en CI) y progreso. Ni las actividades
 * ni el orden de la disección están validados: la interfaz los marca como FICTICIOS.
 */

const DISSECTION = '[FICTICIO] Disección de ejemplo del brazo';
const TOUR = '[FICTICIO] Recorrido de ejemplo del nervio';

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' });
const guide = (page: Page) => page.getByRole('region', { name: 'Guía de la actividad' });

/** Espera a que el visor tenga el modelo cargado (la guía aplica su escena entonces). */
async function waitForModel(page: Page) {
  await expect(page.getByText(/^Detalle: (LOW|MEDIUM|HIGH)$/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Mejorando el nivel de detalle…')).toBeHidden({ timeout: 30_000 });
}

test('catálogo, actividad legible sin 3D y biblioteca, sin iniciar sesión', async ({ page }) => {
  await test.step('el catálogo agrupa las actividades publicadas y filtra por tipo', async () => {
    await page.goto('/');
    await nav(page).getByRole('link', { name: 'Aprendizaje' }).click();
    await expect(page.getByRole('heading', { name: 'Aprendizaje', level: 1 })).toBeVisible();
    const lessons = page.getByRole('region', { name: 'Lecciones' });
    await expect(lessons.getByRole('article')).toHaveCount(2);
    await expect(page.getByRole('region', { name: 'Recorridos guiados' })).toBeVisible();
    await expect(page.getByRole('link', { name: DISSECTION })).toBeVisible();

    await page.getByLabel('Tipo', { exact: true }).selectOption({ label: 'Disecciones guiadas' });
    await expect(page.getByRole('region', { name: 'Lecciones' })).toBeHidden();
    await expect(page.getByRole('article')).toHaveCount(1);
  });

  await test.step('la disección se lee entera sin el visor', async () => {
    await page.getByRole('link', { name: DISSECTION }).click();
    await expect(page.getByRole('heading', { name: DISSECTION, level: 1 })).toBeVisible();
    await expect(page.getByText(/NO es un protocolo de disección validado/)).toBeVisible();
    const lastStep = page
      .getByRole('heading', { name: /\[FICTICIO\] Identificar el nervio y los vasos$/ })
      .locator('xpath=..');
    await expect(lastStep.getByText('Identifica', { exact: true })).toBeVisible();
    await expect(
      lastStep.getByRole('link', { name: '[FICTICIO] Arteria de ejemplo' }),
    ).toBeVisible();
    await expect(page.getByText(/\[FICTICIO\] Manual de ejemplo para desarrollo/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Empezar en el visor 3D' })).toHaveAttribute(
      'href',
      /\/viewer\/[0-9a-f-]{36}\?diseccion=ficticio-diseccion-brazo$/,
    );
    await expect(
      page.getByRole('link', { name: 'Inicia sesión para guardar tu progreso.' }),
    ).toBeVisible();
  });

  await test.step('biblioteca: glosario por letras, imágenes con licencia y bibliografía', async () => {
    await nav(page).getByRole('link', { name: 'Biblioteca' }).click();
    await expect(page.getByRole('heading', { name: 'Biblioteca', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'm', exact: true }).click();
    // El recuento depende de la anatomía real importada (Mandíbula, Maxilar, Músculos...).
    await expect(page.getByText(/^\d+ términos$/)).toBeVisible();
    // Con tantos términos reales, el ficticio se busca por su nombre.
    await page.getByLabel('Buscar un término').fill('exempli');
    await expect(page.getByText('[FICTICIO] Musculus exempli A')).toHaveAttribute('lang', 'la');

    await page.getByRole('tab', { name: 'Imágenes' }).click();
    const image = page.getByRole('img', { name: /^\[FICTICIO\] Esquema geométrico de un brazo/ });
    await expect(image).toBeVisible();
    // La imagen se sirve de verdad (no solo el elemento): tiene tamaño intrínseco.
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBe(640);
    await expect(page.getByText(/Licencia: /).first()).toBeVisible();

    await page.getByRole('tab', { name: 'Bibliografía' }).click();
    await expect(
      page.getByText('Citas: 12 en estructuras · 20 en relaciones · 5 en actividades'),
    ).toBeVisible();
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Autoría Ficticia' })
      .getByRole('button', { name: 'Ver dónde se cita' })
      .click();
    await expect(page.getByRole('link', { name: DISSECTION })).toBeVisible();
  });
});

test('con sesión: disección guiada en el visor, retomar un recorrido y progreso', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const email = `e2e.aprendizaje.${Date.now()}@example.com`;

  await test.step('registro', async () => {
    await page.goto('/register');
    await page.getByLabel('Nombre', { exact: true }).fill('Aprendizaje');
    await page.getByLabel('Apellidos', { exact: true }).fill('Extremo');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill('Ficticia-Segura-2026!');
    await page.getByLabel('Confirmar contraseña', { exact: true }).fill('Ficticia-Segura-2026!');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/app');
  });

  await test.step('la guía aplica la escena de cada paso de la disección', async () => {
    await page.goto('/learning/dissections/ficticio-diseccion-brazo');
    await page.getByRole('link', { name: 'Empezar en el visor 3D' }).click();
    await waitForModel(page);
    await expect(guide(page).getByRole('progressbar', { name: 'Paso 1 de 3' })).toBeVisible();
    await expect(
      guide(page).getByRole('heading', { name: '[FICTICIO] Retirar la piel' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/diseccion=ficticio-diseccion-brazo&paso=1$/);

    // La piel está retirada en el visor.
    await page.getByRole('tab', { name: 'Estructuras' }).click();
    await expect(structureButton(page, '[FICTICIO] Piel de ejemplo')).toContainText('no visible');
    await page.getByRole('tab', { name: 'Guía' }).click();

    const before = await stableCanvas(page);
    await guide(page).getByRole('button', { name: 'Siguiente' }).click();
    await expect(guide(page).getByRole('progressbar', { name: 'Paso 2 de 3' })).toBeVisible();
    await expect(page).toHaveURL(/paso=2$/);
    await expectCanvasChanged(page, before);

    await guide(page).getByRole('button', { name: 'Siguiente' }).click();
    await expect(guide(page).getByRole('progressbar', { name: 'Paso 3 de 3' })).toBeVisible();
    await guide(page).getByRole('button', { name: 'Completar la actividad' }).click();
    await expect(guide(page).getByRole('button', { name: 'Actividad completada' })).toBeDisabled();
  });

  await test.step('un recorrido empezado se retoma en el paso guardado', async () => {
    await page.goto('/learning/tours/ficticio-recorrido-nervio');
    await page.getByRole('link', { name: 'Empezar en el visor 3D' }).click();
    await waitForModel(page);
    await expect(guide(page).getByRole('progressbar', { name: 'Paso 1 de 4' })).toBeVisible();
    await guide(page).getByRole('button', { name: 'Siguiente' }).click();
    await expect(guide(page).getByRole('progressbar', { name: 'Paso 2 de 4' })).toBeVisible();
    await expect(page).toHaveURL(/paso=2$/);

    await nav(page).getByRole('link', { name: 'Mi progreso' }).click();
    // Chromium separa con un espacio el texto visible y el oculto («Continuar : …»).
    await page.getByRole('link', { name: new RegExp(`^Continuar ?: ${escape(TOUR)}$`) }).click();
    await waitForModel(page);
    await expect(guide(page).getByRole('progressbar', { name: 'Paso 2 de 4' })).toBeVisible();
  });

  await test.step('mi progreso resume lo hecho y explica las recomendaciones', async () => {
    await nav(page).getByRole('link', { name: 'Mi progreso' }).click();
    await expect(page.getByRole('heading', { name: 'Mi progreso', level: 1 })).toBeVisible();
    await expect(page.getByText('1 completada · 0 en curso · 1 publicada')).toBeVisible();
    // Estructuras clave de la disección completada: el músculo A y el nervio.
    await expect(page.getByText('Estructuras estudiadas').locator('xpath=..')).toContainText('2');
    await expect(page.getByRole('heading', { name: 'Te recomendamos' })).toBeVisible();
    const studied = page.getByRole('link', { name: '[FICTICIO] Músculo de ejemplo A' });
    await expect(studied.locator('xpath=..')).toContainText('Estudiada · 1 vez');

    // La ficha de la estructura estudiada enlaza las actividades que la tratan.
    await studied.click();
    await expect(
      page.getByRole('region', { name: 'Aprende más' }).getByRole('link', { name: DISSECTION }),
    ).toBeVisible();
  });
});
