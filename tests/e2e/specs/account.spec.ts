import { expect, test } from '../support/fixtures';
import { waitForEmailLink } from '../support/mail';

// Cuenta ficticia y única en cada ejecución (dominio reservado example.com).
const email = `e2e.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@example.com`;
const password = 'Ficticia-Segura-2026!';
const newPassword = 'Ficticia-Renovada-2026!';

test('recorrido de la cuenta: registro, verificación del correo, sesión, cierre, contraseña olvidada e inicio de sesión', async ({
  page,
  context,
}) => {
  // Las peticiones de cuenta comparten el límite «auth» (10 por minuto y cliente): esta
  // prueba hace seis.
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
    await expect(page.getByText(/Todavía no has verificado tu correo/)).toBeVisible();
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
    // Con ella, el indicador sin secreto que la web lee para no preguntar si no hay sesión.
    const sessionHint = (await context.cookies()).find(({ name }) => name === 'alab_has_session');
    expect(sessionHint).toMatchObject({
      value: '1',
      httpOnly: false,
      sameSite: 'Strict',
      path: '/',
    });
  });

  await test.step('verificación del correo con el enlace recibido', async () => {
    await page.goto(await waitForEmailLink(email, '/verify-email'));
    await expect(page.getByText('Correo verificado. ¡Gracias!')).toBeVisible();
    // El código de un solo uso no se queda en la dirección ni en el historial.
    await expect(page).toHaveURL('/verify-email');
    await page.getByRole('main').getByRole('link', { name: 'Ir a mi panel' }).click();
    await expect(page.getByRole('heading', { name: 'Hola, Prueba' })).toBeVisible();
    await expect(page.getByText(/Todavía no has verificado tu correo/)).toBeHidden();
  });

  await test.step('cierre de sesión', async () => {
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
    const cookies = await context.cookies();
    expect(cookies.find(({ name }) => name === 'alab_refresh')).toBeUndefined();
    expect(cookies.find(({ name }) => name === 'alab_has_session')).toBeUndefined();
  });

  await test.step('contraseña olvidada: enlace por correo y contraseña nueva', async () => {
    await page.goto('/login');
    await page.getByRole('link', { name: '¿Has olvidado la contraseña?' }).click();
    await expect(page).toHaveURL('/forgot-password');
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByRole('button', { name: 'Enviar el enlace' }).click();
    await expect(page.getByText(/Si existe una cuenta con esa dirección/)).toBeVisible();

    await page.goto(await waitForEmailLink(email, '/reset-password'));
    await expect(page).toHaveURL('/reset-password');
    await page.getByLabel('Contraseña', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirmar contraseña', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Cambiar la contraseña' }).click();
    await expect(
      page.getByText('Contraseña cambiada. Ya puedes iniciar sesión con la nueva.'),
    ).toBeVisible();
  });

  await test.step('una ruta privada exige iniciar sesión y vuelve a ella después', async () => {
    await page.goto('/app');
    await expect(page).toHaveURL('/login?next=%2Fapp');

    // La contraseña anterior ya no sirve.
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Correo electrónico o contraseña incorrectos.',
    );

    await page.getByLabel('Contraseña', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL('/app');
    await expect(page.getByRole('heading', { name: 'Hola, Prueba' })).toBeVisible();
  });
});
