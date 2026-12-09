import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { apiError, json, mockApi, sessionFor, testUser } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';

const REGISTER = 'POST /api/v1/auth/register/';
const PASSWORD = 'Ficticia-Segura-2026!';

type User = ReturnType<typeof renderApp>['user'];

async function fillForm(user: User, overrides: { password?: string; confirm?: string } = {}) {
  await user.type(await screen.findByLabelText('Nombre'), ' Ana ');
  await user.type(screen.getByLabelText('Apellidos'), 'Ficticia');
  await user.type(screen.getByLabelText('Correo electrónico'), testUser.email);
  await user.type(screen.getByLabelText('Contraseña'), overrides.password ?? PASSWORD);
  await user.type(screen.getByLabelText('Confirmar contraseña'), overrides.confirm ?? PASSWORD);
}

describe('RegisterPage', () => {
  it('valida la longitud mínima y la confirmación de la contraseña', async () => {
    const api = mockApi();
    const { user } = renderApp('/register');

    await fillForm(user, { password: 'corta', confirm: 'distinta' });
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    expect(screen.getByLabelText('Contraseña')).toHaveAccessibleDescription(
      /La contraseña debe tener al menos 10 caracteres\./,
    );
    expect(screen.getByLabelText('Confirmar contraseña')).toHaveAccessibleDescription(
      'Las contraseñas no coinciden.',
    );
    expect(api.calls(REGISTER)).toHaveLength(0);
  });

  it('crea la cuenta con el rol de estudiante y lleva al panel', async () => {
    const api = mockApi({
      [REGISTER]: () => json(sessionFor(), 201),
      'GET /api/v1/users/me/': () => json(testUser),
    });
    const { user, router } = renderApp('/register');

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    expect(await screen.findByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(screen.getByText('Estudiante')).toBeInTheDocument();
    expect(currentPath(router)).toBe('/app');
    const [request] = api.calls(REGISTER);
    expect(request?.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    await expect(request?.json()).resolves.toEqual({
      email: testUser.email,
      password: PASSWORD,
      first_name: 'Ana',
      last_name: 'Ficticia',
    });
  });

  it('muestra en su campo los errores de validación del backend', async () => {
    mockApi({
      [REGISTER]: () =>
        apiError(400, 'validation_error', 'Los datos enviados no son válidos.', {
          email: ['Ya existe una cuenta con este correo electrónico.'],
        }),
    });
    const { user } = renderApp('/register');

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    expect(await screen.findByLabelText('Correo electrónico')).toHaveAccessibleDescription(
      'Ya existe una cuenta con este correo electrónico.',
    );
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
    // El mensaje general no se repite cuando el error pertenece a un campo.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('muestra un aviso general si el error no es de un campo', async () => {
    mockApi({
      [REGISTER]: () =>
        apiError(429, 'throttled', 'Petición limitada. Inténtalo de nuevo en 60 segundos.'),
    });
    const { user } = renderApp('/register');

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Petición limitada.');
  });
});
