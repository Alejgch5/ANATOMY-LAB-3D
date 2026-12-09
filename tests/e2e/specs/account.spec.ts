import { expect, test } from '../support/fixtures';

// Cuenta ficticia y única en cada ejecución (dominio reservado example.com).
const email = `e2e.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@example.com`;
const password = 'Ficticia-Segura-2026!';

test('recorrido de la cuenta: registro, sesión persistente, cierre e inicio de sesión', async ({
  page,
  context,
}) => {
  await test.step('registro', async () => {
    await page.goto('/register');
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba');
    await page.getByLabel('Apellidos', { exact: true }).fill('Extremo');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByLabel('Confirmar contraseña', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();

    await expect(page).toHaveURL('/app');
    await expect(page.getByRole('heading', { name: 'Hola, Prueba' })).toBeVisible();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await expect(page.getByText('Estudiante', { exact: true })).toBeVisible();
  });

  await test.step('la sesión sobrevive a una recarga y el token no se guarda en el navegador', async () => {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Hola, Prueba' })).toBeVisible();

    const storage = await page.evaluate(() =>
      JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]),
    );
    expect(storage).not.toContain('eyJ'); // Prefijo de cualquier JWT.

    const refreshCookie = (await context.cookies()).find(({ name }) => name === 'alab_refresh');
    expect(refreshCookie).toMatchObject({
      httpOnly: true,
      sameSite: 'Strict',
      path: '/api/v1/auth/',
    });
  });

  await test.step('cierre de sesión', async () => {
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
    const cookies = await context.cookies();
    expect(cookies.find(({ name }) => name === 'alab_refresh')).toBeUndefined();
  });

  await test.step('una ruta privada exige iniciar sesión y vuelve a ella después', async () => {
    await page.goto('/app');
    await expect(page).toHaveURL('/login?next=%2Fapp');

    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill('contraseña-incorrecta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Correo electrónico o contraseña incorrectos.',
    );

    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL('/app');
    await expect(page.getByRole('heading', { name: 'Hola, Prueba' })).toBeVisible();
  });
});
