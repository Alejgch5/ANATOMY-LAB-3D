import type { Page } from '@playwright/test';

import { expect, test } from '../support/fixtures';

/**
 * Modelo de negocio (Fase 9; ADR 0048 y 0049) con el proveedor de pagos SIMULADO del entorno
 * de desarrollo: no se cobra nada ni se piden datos de pago. Una cuenta nueva ve la lección
 * FICTICIA del plan Plus bloqueada (las fichas siguen gratis), consulta los planes (sin
 * precios), simula un pago correcto, la lección se desbloquea y cancela Plus al final del
 * periodo. El servidor decide en cada caso: la interfaz solo refleja lo que recibe.
 */

const PASSWORD = 'Ficticia-Segura-2026!';
const LESSON = '/learning/lessons/ficticio-leccion-capas';
const LESSON_TITLE = '[FICTICIO] Lección de ejemplo: capas';

async function register(page: Page, email: string) {
  await page.goto('/register');
  await page.getByLabel('Nombre', { exact: true }).fill('Plus');
  await page.getByLabel('Apellidos', { exact: true }).fill('Extremo');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL('/app');
}

test('Free → Plus con el pago simulado: la lección Plus se desbloquea y se cancela', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = `e2e.plus.${Date.now()}@example.com`;

  await test.step('sin sesión, la lección Plus es una muestra y los planes no tienen precio', async () => {
    await page.goto(LESSON);
    await expect(page.getByRole('heading', { name: LESSON_TITLE, level: 1 })).toBeVisible();
    await expect(page.getByText('Del plan Plus', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pasos' })).toBeHidden();
    // Sus fichas siguen siendo gratuitas.
    await expect(
      page.getByRole('heading', { name: 'Estructuras clave (fichas gratuitas)' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Ver los planes' }).click();
    await expect(page).toHaveURL('/plans');
    await expect(page.getByText('Precio por definir')).toHaveCount(2);
    await expect(page.getByText(/los pagos son SIMULADOS/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Inicia sesión para hacerte Plus' })).toBeVisible();
  });

  await test.step('con una cuenta nueva (Free), la lección sigue bloqueada', async () => {
    await register(page, email);
    await page.goto('/app/subscription');
    await expect(page.getByTestId('my-plan')).toHaveText('Free');
    await page.goto(LESSON);
    await expect(page.getByRole('heading', { name: LESSON_TITLE, level: 1 })).toBeVisible();
    await expect(page.getByText('Del plan Plus', { exact: true })).toBeVisible();
  });

  await test.step('el pago simulado correcto activa Plus', async () => {
    await page.getByRole('navigation').getByRole('link', { name: 'Planes' }).click();
    await expect(page.getByText('Tu plan actual')).toBeVisible();
    await page.getByRole('button', { name: 'Hazte Plus' }).click();
    await expect(page).toHaveURL(/\/billing\/simulated\/[0-9a-f-]{36}$/);
    await expect(page.getByText(/\[SIMULACIÓN\] Entorno de desarrollo/)).toBeVisible();
    await expect(page.getByText('Plan: Plus')).toBeVisible();
    await page.getByRole('button', { name: 'Simular un pago correcto' }).click();
    await expect(page).toHaveURL('/app/subscription?pago=ok');
    await expect(page.getByText('Pago confirmado: ya tienes Plus.')).toBeVisible();
    await expect(page.getByTestId('my-plan')).toHaveText('Plus');
    await expect(page.getByText('Tu suscripción')).toBeVisible();
    await expect(page.getByText(/^Se renueva el/)).toBeVisible();
  });

  await test.step('con Plus, la lección se abre entera', async () => {
    await page.goto(LESSON);
    await expect(page.getByRole('heading', { name: LESSON_TITLE, level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pasos' })).toBeVisible();
    await expect(page.getByText('Del plan Plus', { exact: true })).toBeHidden();
  });

  await test.step('cancelar mantiene Plus hasta el final del periodo y se puede deshacer', async () => {
    await page.goto('/app/subscription');
    await page.getByRole('button', { name: 'Cancelar Plus' }).click();
    await page.getByRole('button', { name: 'Sí, continuar' }).click();
    await expect(page.getByText(/^Termina el/)).toBeVisible();
    await expect(page.getByTestId('my-plan')).toHaveText('Plus');
    await page.getByRole('button', { name: 'Mantener Plus' }).click();
    await expect(page.getByText(/^Se renueva el/)).toBeVisible();
  });
});
