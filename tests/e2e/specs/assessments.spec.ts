import { expect, test } from '../support/fixtures';

/**
 * Laboratorio de evaluación (Fase 6, ADR 0040). Las preguntas se sortean, así que las
 * comprobaciones no dependen de cuál salga: un spotter cronometrado sobre el modelo FICTICIO
 * (seed_fictitious_content) y una práctica con la anatomía real importada.
 */

const SPOTTER = '[FICTICIO] Spotter de ejemplo cronometrado';
const PASSWORD = 'Ficticia-Segura-2026!';

test('sin sesión se ven las evaluaciones publicadas y se pide iniciar sesión', async ({ page }) => {
  await page.goto('/evaluations');

  await expect(
    page.getByRole('heading', { name: 'Laboratorio de evaluación', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(SPOTTER)).toBeVisible();
  await expect(page.getByText(/Inicia sesión para hacer evaluaciones/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Práctica libre' })).toHaveCount(0);
});

test('con sesión: spotter cronometrado, práctica con anatomía real y estadísticas', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const email = `e2e.evaluaciones.${Date.now()}@example.com`;

  await test.step('registro', async () => {
    await page.goto('/register');
    await page.getByLabel('Nombre', { exact: true }).fill('Evaluación');
    await page.getByLabel('Apellidos', { exact: true }).fill('Extremo');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Confirmar contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/app');
  });

  await test.step('spotter: estación con tiempo, sin corrección hasta terminar', async () => {
    await page.goto('/evaluations');
    await page.getByRole('button', { name: `Empezar: ${SPOTTER}` }).click();
    await expect(page).toHaveURL(/\/evaluations\/attempts\//);
    await expect(page.getByTestId('exam-timer')).toContainText('Tiempo restante:');
    await expect(page.getByTestId('station-timer')).toContainText('Estación:');
    await expect(
      page.getByRole('heading', { name: '¿Qué estructura está resaltada en el modelo?' }),
    ).toBeVisible();
    await expect(page.getByTestId('quiz-canvas')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Datos FICTICIOS de desarrollo')).toBeVisible();

    await page.getByRole('textbox', { name: 'Nombre de la estructura' }).fill('no es esta');
    await page.getByRole('button', { name: 'Responder' }).click();
    await expect(page.getByText('Respuesta guardada.')).toBeVisible();
    await expect(page.getByTestId('question-feedback')).toHaveCount(0);

    await page.getByRole('button', { name: 'Terminar' }).click();
    await expect(page.getByText(/Quedan preguntas sin contestar/)).toBeVisible();
    await page.getByRole('button', { name: 'Terminar' }).click();
    await expect(page.getByTestId('attempt-score')).toHaveText('0 %');
    await expect(page.getByText('0 de 4 correctas · No aprobado')).toBeVisible();
    // Cada estación muestra los nombres aceptados de la estructura resaltada.
    await expect(page.getByText('Nombres aceptados')).toHaveCount(4);
    await expect(page.getByText('Incorrecto')).toHaveCount(1);
    await expect(page.getByText('Sin contestar')).toHaveCount(3);
  });

  await test.step('práctica con la anatomía real: corrección con su fuente', async () => {
    await page.goto('/evaluations');
    for (const kind of ['Región de una estructura', 'Relaciones anatómicas']) {
      await page.getByRole('checkbox', { name: new RegExp(kind) }).uncheck();
    }
    await page.getByLabel('Número de preguntas').fill('2');
    await page.getByRole('button', { name: 'Empezar la práctica' }).click();
    await expect(page).toHaveURL(/\/evaluations\/attempts\//);
    await expect(page.getByText('Datos pendientes de revisión académica').first()).toBeVisible();

    await page.getByRole('radio').first().check();
    await page.getByRole('button', { name: 'Responder' }).click();
    const feedback = page.getByTestId('question-feedback');
    await expect(feedback).toBeVisible();
    await expect(feedback.getByText(/^Correcto$|^Incorrecto$/)).toBeVisible();
    await expect(feedback.getByText(/^Respuesta correcta: /)).toBeVisible();
    await expect(feedback.getByText(/Según su ficha publicada/)).toBeVisible();
    // Fuentes de la ficha (modelo 3D de origen y concepto de FMA).
    await expect(feedback.getByText('Fuentes')).toBeVisible();
    await expect(feedback.locator('ul.list-disc li').first()).toBeVisible();

    await page.getByRole('button', { name: 'Terminar' }).click();
    await page.getByRole('button', { name: 'Terminar' }).click();
    await expect(page.getByTestId('attempt-score')).toBeVisible();
  });

  await test.step('estadísticas: solo cuentan lo contestado', async () => {
    await page.getByRole('link', { name: 'Mis resultados y estadísticas' }).click();
    await expect(
      page.getByRole('heading', { name: 'Mis resultados y estadísticas', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('Preguntas contestadas').locator('..')).toContainText('2');
    await expect(page.getByText('Intentos terminados').locator('..')).toContainText('2');
    await expect(page.getByRole('heading', { name: 'Por tipo de pregunta' })).toBeVisible();
  });

  await test.step('caso clínico FICTICIO: presentación, respuesta y explicación', async () => {
    await page.goto('/learning/cases/ficticio-caso-nervio');
    await expect(page.getByRole('heading', { name: 'Presentación del caso' })).toBeVisible();
    // La página del caso no adelanta las respuestas.
    await expect(page.getByText('[FICTICIO] El nervio de ejemplo')).toHaveCount(0);
    await page.getByRole('button', { name: 'Resolver el caso' }).click();
    await expect(page).toHaveURL(/\/evaluations\/attempts\//);
    await expect(page.getByText(/^\[FICTICIO\] Paciente inventado/)).toBeVisible();

    await page.getByRole('radio', { name: '[FICTICIO] El nervio de ejemplo' }).check();
    await page.getByRole('button', { name: 'Responder' }).click();
    const feedback = page.getByTestId('question-feedback');
    await expect(feedback.getByText('Correcto', { exact: true })).toBeVisible();
    await expect(feedback.getByText(/inerva el músculo A/)).toBeVisible();
    await expect(
      feedback.getByRole('link', { name: '[FICTICIO] Nervio de ejemplo' }),
    ).toBeVisible();
  });
});
