import { expect, test } from '../support/fixtures';

test('la portada carga y el estado del sistema consulta el backend real', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('ANATOMY LAB 3D');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Anatomía humana en 3D para la universidad' }),
  ).toBeVisible();

  await page.getByRole('link', { name: /^Estado del sistema: / }).click();
  await expect(page).toHaveURL('/status');

  // API, PostgreSQL y Redis responden de verdad (no hay datos simulados).
  for (const label of ['API (Django)', 'Base de datos (PostgreSQL)', 'Caché y colas (Redis)']) {
    await expect(page.getByRole('listitem').filter({ hasText: label })).toContainText('Operativo');
  }
  await expect(page.getByText('0.4.0', { exact: true })).toBeVisible();
});

test('el tema y el idioma se aplican y se recuerdan al recargar', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveClass(/\bdark\b/);

  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click();
  await page.getByRole('button', { name: 'Inglés' }).click();
  await expect(html).not.toHaveClass(/\bdark\b/);
  await expect(html).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '3D human anatomy for universities',
  );

  await page.reload();
  await expect(html).not.toHaveClass(/\bdark\b/);
  await expect(html).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
});
