import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { apiError, json, mockApi, noContent, sessionFor, testUser } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';

const RESET = 'POST /api/v1/auth/password/reset/';
const RESET_CONFIRM = 'POST /api/v1/auth/password/reset/confirm/';
const VERIFY = 'POST /api/v1/auth/email/verify/';
const RESEND = 'POST /api/v1/auth/email/verification/';
const PASSWORD = 'Ficticia-Nueva-2026!';

describe('contraseña olvidada (/forgot-password)', () => {
  it('se llega desde el inicio de sesión y valida el correo sin llamar a la API', async () => {
    const api = mockApi();
    const { user, router } = renderApp('/login');

    await user.click(await screen.findByRole('link', { name: '¿Has olvidado la contraseña?' }));
    expect(currentPath(router)).toBe('/forgot-password');
    await user.click(screen.getByRole('button', { name: 'Enviar el enlace' }));

    expect(screen.getByLabelText('Correo electrónico')).toHaveAccessibleDescription(
      'Este campo es obligatorio.',
    );
    expect(api.calls(RESET)).toHaveLength(0);
  });

  it('pide el enlace y responde igual exista o no la cuenta', async () => {
    const api = mockApi({ [RESET]: () => json({ detail: 'ok' }, 202) });
    const { user } = renderApp('/forgot-password');

    await user.type(await screen.findByLabelText('Correo electrónico'), ` ${testUser.email} `);
    await user.click(screen.getByRole('button', { name: 'Enviar el enlace' }));

    expect(
      await screen.findByText(/Si existe una cuenta con esa dirección, te hemos enviado un enlace/),
    ).toBeInTheDocument();
    await expect(api.calls(RESET)[0]?.json()).resolves.toEqual({ email: testUser.email });
    expect(screen.queryByRole('button', { name: 'Enviar el enlace' })).not.toBeInTheDocument();
  });
});

describe('nueva contraseña (/reset-password)', () => {
  it('sin código en el enlace, ofrece pedir otro', async () => {
    mockApi();
    renderApp('/reset-password');

    expect(
      await screen.findByText('El enlace no es válido: falta el código. Pide uno nuevo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pedir un enlace nuevo' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('valida la contraseña nueva en el cliente', async () => {
    const api = mockApi();
    const { user } = renderApp('/reset-password?token=uid.codigo');

    await user.type(await screen.findByLabelText('Contraseña'), 'corta');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'distinta');
    await user.click(screen.getByRole('button', { name: 'Cambiar la contraseña' }));

    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Confirmar contraseña')).toHaveAccessibleDescription(
      'Las contraseñas no coinciden.',
    );
    expect(api.calls(RESET_CONFIRM)).toHaveLength(0);
  });

  it('cambia la contraseña con el código del enlace y lleva a iniciar sesión', async () => {
    const api = mockApi({ [RESET_CONFIRM]: () => noContent() });
    const { user, router } = renderApp('/reset-password?token=uid.codigo');
    // El código sale de la dirección en cuanto se lee (historial y cabecera Referer).
    await waitFor(() => expect(currentPath(router)).toBe('/reset-password'));

    await user.type(await screen.findByLabelText('Contraseña'), PASSWORD);
    await user.type(screen.getByLabelText('Confirmar contraseña'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Cambiar la contraseña' }));

    expect(
      await screen.findByText('Contraseña cambiada. Ya puedes iniciar sesión con la nueva.'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Iniciar sesión' }),
    ).toHaveAttribute('href', '/login');
    await expect(api.calls(RESET_CONFIRM)[0]?.json()).resolves.toEqual({
      token: 'uid.codigo',
      password: PASSWORD,
    });
  });

  it('muestra el motivo si el enlace ha caducado o la contraseña no es válida', async () => {
    const api = mockApi({
      [RESET_CONFIRM]: () =>
        apiError(400, 'validation_error', 'Datos no válidos.', {
          token: ['El enlace no es válido o ha caducado.'],
        }),
    });
    const { user } = renderApp('/reset-password?token=uid.caducado');

    await user.type(await screen.findByLabelText('Contraseña'), PASSWORD);
    await user.type(screen.getByLabelText('Confirmar contraseña'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Cambiar la contraseña' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El enlace no es válido o ha caducado.',
    );

    api.on(RESET_CONFIRM, () =>
      apiError(400, 'validation_error', 'Datos no válidos.', {
        password: ['Esta contraseña es demasiado común.'],
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Cambiar la contraseña' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Contraseña')).toHaveAccessibleDescription(
        /Esta contraseña es demasiado común\./,
      ),
    );
  });
});

describe('verificación del correo', () => {
  it('verifica con el enlace una sola vez y quita el código de la dirección', async () => {
    const api = mockApi({ [VERIFY]: () => json({ email_verified: true }) });
    const { router } = renderApp('/verify-email?token=codigo-ficticio');

    expect(await screen.findByText('Correo verificado. ¡Gracias!')).toBeInTheDocument();
    expect(currentPath(router)).toBe('/verify-email');
    expect(api.calls(VERIFY)).toHaveLength(1);
    await expect(api.calls(VERIFY)[0]?.json()).resolves.toEqual({ token: 'codigo-ficticio' });
  });

  it('informa si el enlace no es válido, ha caducado o no tiene código', async () => {
    mockApi({
      [VERIFY]: () =>
        apiError(400, 'validation_error', 'Datos no válidos.', { token: ['No válido.'] }),
    });
    const { unmount } = renderApp('/verify-email?token=caducado');
    expect(await screen.findByText('El enlace no es válido o ha caducado.')).toBeInTheDocument();
    unmount();

    renderApp('/verify-email');
    expect(await screen.findByText('El enlace no es válido: falta el código.')).toBeInTheDocument();
  });

  it('el panel avisa de que falta verificar y reenvía el enlace', async () => {
    const api = mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor({ ...testUser, email_verified: false })),
      'GET /api/v1/users/me/': () => json({ ...testUser, email_verified: false }),
      [RESEND]: () => json({ detail: 'ok' }, 202),
    });
    const { user } = renderApp('/app');

    expect(await screen.findByText(/Todavía no has verificado tu correo/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reenviar el enlace' }));

    expect(
      await screen.findByText('Te hemos enviado un nuevo enlace de confirmación.'),
    ).toBeInTheDocument();
    expect(api.calls(RESEND)).toHaveLength(1);
  });

  it('si el correo ya estaba verificado, lo dice en lugar de mostrar un error', async () => {
    mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor({ ...testUser, email_verified: false })),
      'GET /api/v1/users/me/': () => json({ ...testUser, email_verified: false }),
      [RESEND]: () => apiError(409, 'already_verified', 'El correo ya está verificado.'),
    });
    const { user } = renderApp('/app');

    await user.click(await screen.findByRole('button', { name: 'Reenviar el enlace' }));

    expect(await screen.findByText('Tu correo ya está verificado.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reenviar el enlace' })).not.toBeInTheDocument();
  });

  it('con el correo verificado no hay aviso', async () => {
    mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json(testUser),
    });
    renderApp('/app');

    expect(await screen.findByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(screen.queryByText(/Todavía no has verificado tu correo/)).not.toBeInTheDocument();
  });
});
