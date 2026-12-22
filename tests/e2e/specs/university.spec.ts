import { readFile } from 'node:fs/promises';

import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';
import { waitForEmailLink, waitForEmailPath } from '../support/mail';

/**
 * Plataforma universitaria (Fase 8; ADR 0045, 0046 y 0047) con la institución FICTICIA de
 * seed_fictitious_institution: la administración invita a un docente, que acepta con su
 * correo verificado y crea un curso con una actividad y una evaluación; un estudiante entra con
 * el código y hace la evaluación, y el docente ve sus calificaciones y las descarga en CSV.
 */

const PASSWORD = 'Ficticia-Segura-2026!';
const INSTITUTION = '[FICTICIO] Universidad de Ejemplo';
const ADMIN = 'admin.universidad@example.com';
const MODULE = '[FICTICIO] Bloque E2E';
const ASSESSMENT = '[FICTICIO] Control E2E';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/app');
}

async function logout(page: Page) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
}

async function register(page: Page, email: string, firstName: string) {
  await page.goto('/register');
  await page.getByLabel('Nombre', { exact: true }).fill(firstName);
  await page.getByLabel('Apellidos', { exact: true }).fill('Extremo');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL('/app');
}

test('invitación, curso con evaluación, estudiante con código y calificaciones', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const teacherEmail = `e2e.docente.${stamp}@example.com`;
  const studentEmail = `e2e.estudiante.${stamp}@example.com`;
  const course = `[FICTICIO] Curso E2E ${stamp}`;
  let joinCode = '';

  await test.step('la administración invita a un docente', async () => {
    await login(page, ADMIN);
    await page.getByRole('navigation').getByRole('link', { name: 'Mis cursos' }).click();
    await page.getByRole('link', { name: `Administrar ${INSTITUTION}` }).click();
    await expect(page.getByRole('heading', { name: INSTITUTION, level: 1 })).toBeVisible();
    await page.getByRole('tab', { name: 'Invitaciones' }).click();
    await page.getByLabel('Correo electrónico', { exact: true }).fill(teacherEmail);
    await page.getByRole('combobox', { name: 'Rol' }).selectOption({ label: 'Docente' });
    await page.getByRole('button', { name: 'Enviar la invitación' }).click();
    await expect(page.getByText(`Invitación enviada a ${teacherEmail}.`)).toBeVisible();
    await logout(page);
  });

  await test.step('el docente se registra, verifica su correo y acepta la invitación', async () => {
    await register(page, teacherEmail, 'Docente');
    // El correo de la invitación lleva a la página de invitaciones (sin token: ADR 0045).
    expect(await waitForEmailPath(teacherEmail, '/app/invitations')).toBe('/app/invitations');
    await page.goto(await waitForEmailLink(teacherEmail, '/verify-email'));
    await expect(page.getByText('Correo verificado. ¡Gracias!')).toBeVisible();
    // Sin recargar la página: la sesión sigue en memoria (el refresco rota la cookie).
    await page.getByRole('navigation').getByRole('link', { name: 'Mis cursos' }).click();
    await page.getByRole('link', { name: 'Ver las invitaciones' }).click();
    await expect(page.getByText('Rol: Docente')).toBeVisible();
    await page.getByRole('button', { name: `Aceptar: ${INSTITUTION}` }).click();
    await expect(page.getByText(`Ya formas parte de ${INSTITUTION}.`)).toBeVisible();
  });

  await test.step('el docente crea el curso con una actividad y una evaluación', async () => {
    await page.getByRole('link', { name: 'Ir a mis cursos' }).click();
    await page.getByLabel('Título', { exact: true }).fill(course);
    await page.getByRole('button', { name: 'Crear el curso' }).click();
    await expect(page.getByRole('heading', { name: course, level: 1 })).toBeVisible();
    await expect(page.getByText(/^Borrador: los estudiantes no ven el curso/)).toBeVisible();

    await page.getByLabel('Título del módulo').fill(MODULE);
    await page.getByRole('button', { name: 'Añadir un módulo' }).click();
    await expect(page.getByRole('heading', { name: MODULE })).toBeVisible();

    await page.getByRole('button', { name: `Añadir una actividad: ${MODULE}` }).click();
    await page
      .getByRole('combobox', { name: 'Actividad publicada' })
      .selectOption('TOUR:ficticio-recorrido-nervio');
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '[FICTICIO] Recorrido de ejemplo del nervio' }),
    ).toBeVisible();

    await page.getByRole('button', { name: `Añadir una evaluación: ${MODULE}` }).click();
    await page.getByLabel('Título de la evaluación').fill(ASSESSMENT);
    await page.getByLabel('Número de preguntas').fill('2');
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(page.getByRole('heading', { name: ASSESSMENT })).toBeVisible();

    await page.getByRole('tab', { name: 'Ajustes' }).click();
    await page.getByRole('radio', { name: /^Activo/ }).check();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Cambios guardados.')).toBeVisible();

    await page.getByRole('tab', { name: 'Estudiantes y grupos' }).click();
    joinCode = ((await page.getByTestId('join-code').textContent()) ?? '').trim();
    expect(joinCode).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    await logout(page);
  });

  await test.step('un estudiante entra con el código y hace la evaluación', async () => {
    await register(page, studentEmail, 'Estudiante');
    await page.getByRole('navigation').getByRole('link', { name: 'Mis cursos' }).click();
    // El código no distingue mayúsculas.
    await page.getByLabel('Código del curso').fill(joinCode.toLowerCase());
    await page.getByRole('button', { name: 'Entrar en el curso' }).click();
    await expect(page.getByRole('heading', { name: course, level: 1 })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Abrir: [FICTICIO] Recorrido de ejemplo del nervio' }),
    ).toBeVisible();

    await page.getByRole('button', { name: `Empezar: ${ASSESSMENT}` }).click();
    await expect(page).toHaveURL(/\/evaluations\/attempts\//);
    await page.getByRole('radio').first().check();
    await page.getByRole('button', { name: 'Responder' }).click();
    await expect(page.getByText('Respuesta guardada.')).toBeVisible();
    await page.getByRole('button', { name: 'Terminar' }).click();
    await expect(page.getByText(/Quedan preguntas sin contestar/)).toBeVisible();
    await page.getByRole('button', { name: 'Terminar' }).click();
    await expect(page.getByTestId('attempt-score')).toBeVisible();

    await page.getByRole('link', { name: 'Volver al curso' }).click();
    await expect(page.getByRole('heading', { name: course, level: 1 })).toBeVisible();
    await expect(page.getByText(/^1 intento · Mejor resultado: /)).toBeVisible();
    await logout(page);
  });

  await test.step('el docente ve las calificaciones y las descarga en CSV', async () => {
    await login(page, teacherEmail);
    await page.getByRole('navigation').getByRole('link', { name: 'Mis cursos' }).click();
    await page.getByRole('link', { name: course }).click();
    await page.getByRole('tab', { name: 'Calificaciones' }).click();
    const row = page.getByRole('row', { name: new RegExp(studentEmail.replace(/\./g, '\\.')) });
    await expect(row).toContainText('Sin empezar');
    await expect(row).toContainText(/% · 1 intento/);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar CSV' }).click();
    const file = await download;
    const csv = await readFile(await file.path(), 'utf8');
    expect(csv).toContain(studentEmail);
    expect(csv).toContain(ASSESSMENT);
    await logout(page);
  });

  await test.step('la administración ve el curso en las estadísticas agregadas', async () => {
    await login(page, ADMIN);
    await page.getByRole('navigation').getByRole('link', { name: 'Mis cursos' }).click();
    await page.getByRole('link', { name: `Administrar ${INSTITUTION}` }).click();
    await page.getByRole('tab', { name: 'Estadísticas' }).click();
    await expect(page.getByText(/la administración no ve el trabajo individual/)).toBeVisible();
    await expect(
      page.getByRole('row', { name: new RegExp(course.replace(/[[\]]/g, '\\$&')) }),
    ).toBeVisible();
  });
});
