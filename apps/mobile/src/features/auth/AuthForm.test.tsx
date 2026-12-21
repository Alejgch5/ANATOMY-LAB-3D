import { fireEvent, screen } from '@testing-library/react-native';

import { readRefreshToken } from '../../services/secureStorage';
import { useSessionStore } from '../../stores/session';
import { mockFetch } from '../../test/fetch';
import { session } from '../../test/fixtures';
import { secureStoreMock } from '../../test/mocks';
import { renderWithClient, resetRouter, router } from '../../test/render';
import { AuthForm } from './AuthForm';
import type * as RenderHelpers from '../../test/render';

jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
}));

beforeEach(() => {
  secureStoreMock().reset();
  resetRouter();
  useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
});

async function fill(testID: string, value: string) {
  await fireEvent.changeText(screen.getByTestId(testID), value);
}

describe('inicio de sesión', () => {
  it('pide los campos obligatorios', async () => {
    const fetch = mockFetch();
    await renderWithClient(<AuthForm mode="login" />);

    await fireEvent.press(screen.getByTestId('auth-submit'));

    expect(screen.getAllByText('Este campo es obligatorio.')).toHaveLength(2);
    expect(fetch.calls).toHaveLength(0);
  });

  it('inicia la sesión, guarda el refresh token en el llavero y vuelve', async () => {
    const fetch = mockFetch().on('POST', '/api/v1/auth/native/login/', { body: session() });
    await renderWithClient(<AuthForm mode="login" />);

    await fill('auth-email', ' estudiante.ficticia@example.com ');
    await fill('auth-password', 'Ficticia-Segura-2026!');
    await fireEvent.press(screen.getByTestId('auth-submit'));

    expect(fetch.calls[0]?.body).toEqual({
      email: 'estudiante.ficticia@example.com',
      password: 'Ficticia-Segura-2026!',
    });
    expect(useSessionStore.getState().status).toBe('authenticated');
    expect(await readRefreshToken()).toBe('refresh-ficticio');
    expect(router.back).toHaveBeenCalled();
  });

  it('Intro en la contraseña envía el formulario', async () => {
    const fetch = mockFetch().on('POST', '/api/v1/auth/native/login/', { body: session() });
    await renderWithClient(<AuthForm mode="login" />);

    await fill('auth-email', 'estudiante.ficticia@example.com');
    await fill('auth-password', 'Ficticia-Segura-2026!');
    await fireEvent(screen.getByTestId('auth-password'), 'submitEditing');

    expect(fetch.calls.map((call) => call.path)).toEqual(['/api/v1/auth/native/login/']);
    expect(useSessionStore.getState().status).toBe('authenticated');
  });

  it('explica las credenciales incorrectas y la falta de conexión', async () => {
    mockFetch()
      .on('POST', '/api/v1/auth/native/login/', {
        status: 401,
        body: { code: 'authentication_failed', detail: 'x' },
      })
      .on('POST', '/api/v1/auth/native/login/', new TypeError('sin red'));
    await renderWithClient(<AuthForm mode="login" />);
    await fill('auth-email', 'a@example.com');
    await fill('auth-password', 'clave');

    await fireEvent.press(screen.getByTestId('auth-submit'));
    expect(
      await screen.findByText('El correo o la contraseña no son correctos.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('auth-submit'));
    expect(await screen.findByText('Esta función necesita conexión a Internet.')).toBeOnTheScreen();
  });
});

describe('registro', () => {
  it('muestra los errores de validación del servidor junto a cada campo', async () => {
    mockFetch().on('POST', '/api/v1/auth/native/register/', {
      status: 400,
      body: {
        code: 'validation_error',
        detail: 'Datos no válidos.',
        errors: { password: ['La contraseña es demasiado común.'] },
      },
    });
    await renderWithClient(<AuthForm mode="register" />);
    await fill('auth-first_name', 'Nora');
    await fill('auth-last_name', 'Ficticia');
    await fill('auth-email', 'nora@example.com');
    await fill('auth-password', '12345678');

    await fireEvent.press(screen.getByTestId('auth-submit'));

    expect(await screen.findByText('La contraseña es demasiado común.')).toBeOnTheScreen();
    expect(useSessionStore.getState().status).toBe('anonymous');
  });

  it('cambia entre registro e inicio de sesión', async () => {
    mockFetch();
    await renderWithClient(<AuthForm mode="register" />);

    await fireEvent.press(screen.getByRole('button', { name: '¿Ya tienes cuenta? Inicia sesión' }));

    expect(router.replace).toHaveBeenCalledWith('/login');
  });
});
