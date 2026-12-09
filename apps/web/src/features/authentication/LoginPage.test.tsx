import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useSessionStore } from '../../stores/sessionStore';
import { apiError, json, mockApi, sessionFor, testUser } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';

const LOGIN = 'POST /api/v1/auth/login/';
const PASSWORD = 'Ficticia-Segura-2026!';

async function fillAndSubmit(user: ReturnType<typeof renderApp>['user'], email: string) {
  await user.type(await screen.findByLabelText('Correo electrónico'), email);
  await user.type(screen.getByLabelText('Contraseña'), PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('LoginPage', () => {
  it('valida en el cliente sin llamar a la API', async () => {
    const api = mockApi();
    const { user } = renderApp('/login');

    await user.click(await screen.findByRole('button', { name: 'Entrar' }));

    expect(screen.getByLabelText('Correo electrónico')).toHaveAccessibleDescription(
      'Este campo es obligatorio.',
    );
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('aria-invalid', 'true');
    expect(api.calls(LOGIN)).toHaveLength(0);
  });

  it('inicia sesión y lleva al panel', async () => {
    const api = mockApi({
      [LOGIN]: () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json(testUser),
    });
    const { user, router } = renderApp('/login');

    await fillAndSubmit(user, `  ${testUser.email} `);

    expect(await screen.findByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/app');
    const [request] = api.calls(LOGIN);
    expect(request?.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    await expect(request?.json()).resolves.toEqual({ email: testUser.email, password: PASSWORD });
  });

  it('vuelve a la página interna indicada en ?next=', async () => {
    mockApi({ [LOGIN]: () => json(sessionFor()) });
    const { user, router } = renderApp('/login?next=%2Fstatus');

    await fillAndSubmit(user, testUser.email);

    expect(await screen.findByRole('heading', { name: 'Estado del sistema' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/status');
  });

  it('ignora destinos externos en ?next= (redirección abierta)', async () => {
    mockApi({
      [LOGIN]: () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json(testUser),
    });
    const { user, router } = renderApp('/login?next=%2F%2Fexterno.example');

    await fillAndSubmit(user, testUser.email);

    expect(await screen.findByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/app');
  });

  it('muestra el error del backend y no abre sesión', async () => {
    mockApi({
      [LOGIN]: () =>
        apiError(401, 'invalid_credentials', 'Correo electrónico o contraseña incorrectos.'),
    });
    const { user } = renderApp('/login');

    await fillAndSubmit(user, testUser.email);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Correo electrónico o contraseña incorrectos.',
    );
    expect(useSessionStore.getState().status).toBe('anonymous');

    // Al corregir los datos, el error anterior deja de mostrarse.
    await user.type(screen.getByLabelText('Contraseña'), 'x');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('informa cuando no hay conexión con el servidor', async () => {
    mockApi({
      [LOGIN]: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    const { user } = renderApp('/login');

    await fillAndSubmit(user, testUser.email);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo conectar con el servidor.',
    );
  });
});
