import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { PREFERENCES_STORAGE_KEY } from '../../stores/preferencesStore';
import { json, mockApi, sessionFor, testUser } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';
import { useViewerPreferences, VIEWER_PREFERENCES_KEY } from '../viewer/viewerPreferences';

const initialViewerPreferences = useViewerPreferences.getInitialState();

beforeEach(() => {
  useViewerPreferences.setState(initialViewerPreferences, true);
});

const signedIn = (user = testUser) => ({
  'POST /api/v1/auth/refresh/': () => json(sessionFor(user)),
  'GET /api/v1/users/me/': () => json(user),
});

describe('configuración (/settings)', () => {
  it('se abre desde la cabecera y cambia el tema y el idioma, que se recuerdan', async () => {
    mockApi();
    const { user, router } = renderApp('/');

    await user.click(screen.getByRole('link', { name: 'Configuración' }));
    expect(currentPath(router)).toBe('/settings');
    expect(screen.getByRole('heading', { name: 'Configuración', level: 1 })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Claro' }));
    expect(document.documentElement).not.toHaveClass('dark');
    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(screen.getByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('radio', { name: 'Español' }).closest('label')).toHaveAttribute(
      'lang',
      'es',
    );
    expect(JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}')).toMatchObject({
      state: { theme: 'light', locale: 'en' },
    });
  });

  it('guarda las preferencias del visor 3D, también volver a las automáticas', async () => {
    mockApi();
    const { user } = renderApp('/settings');
    const quality = screen.getByRole('group', { name: 'Calidad gráfica' });
    const motion = screen.getByRole('group', { name: 'Movimientos de la cámara' });
    expect(
      within(quality).getByRole('radio', { name: 'Según el equipo (recomendada)' }),
    ).toBeChecked();

    await user.click(within(quality).getByRole('radio', { name: 'Alta' }));
    await user.click(within(motion).getByRole('radio', { name: 'Sin animación' }));
    await user.click(
      screen.getByRole('checkbox', {
        name: 'Reducir la calidad automáticamente si el rendimiento es bajo',
      }),
    );
    expect(useViewerPreferences.getState()).toMatchObject({
      quality: 'HIGH',
      animateCamera: false,
      autoQuality: false,
    });
    expect(JSON.parse(localStorage.getItem(VIEWER_PREFERENCES_KEY) ?? '{}')).toMatchObject({
      state: { quality: 'HIGH', animateCamera: false, autoQuality: false },
    });

    await user.click(within(quality).getByRole('radio', { name: 'Según el equipo (recomendada)' }));
    await user.click(within(motion).getByRole('radio', { name: /^Según el sistema/ }));
    expect(useViewerPreferences.getState()).toMatchObject({ quality: null, animateCamera: null });
  });

  it('sin sesión invita a iniciarla para gestionar la cuenta', () => {
    mockApi();
    renderApp('/settings');

    expect(
      screen.getByRole('link', { name: 'Inicia sesión para gestionar tu cuenta.' }),
    ).toHaveAttribute('href', '/login?next=/settings');
    expect(screen.queryByRole('heading', { name: 'Cuenta' })).not.toBeInTheDocument();
  });

  it('con sesión muestra el correo verificado y envía el enlace para cambiar la contraseña', async () => {
    const api = mockApi({
      ...signedIn(),
      'POST /api/v1/auth/password/reset/': () => json({ detail: 'ok' }, 202),
    });
    const { user } = renderApp('/settings');

    expect(await screen.findByRole('heading', { name: 'Cuenta' })).toBeInTheDocument();
    expect(screen.getByText(testUser.email)).toBeInTheDocument();
    expect(screen.getByText('Verificado')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviarme el enlace' }));

    expect(
      await screen.findByText(`Te hemos enviado el enlace a ${testUser.email}.`),
    ).toBeInTheDocument();
    await expect(api.calls('POST /api/v1/auth/password/reset/')[0]?.json()).resolves.toEqual({
      email: testUser.email,
    });
  });

  it('con el correo sin verificar ofrece reenviar el enlace', async () => {
    mockApi(signedIn({ ...testUser, email_verified: false }));
    renderApp('/settings');

    expect(await screen.findByText(/Todavía no has verificado tu correo/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reenviar el enlace' })).toBeInTheDocument();
    expect(screen.queryByText('Verificado')).not.toBeInTheDocument();
  });

  it('con la verificación obligatoria explica qué queda limitado', async () => {
    mockApi(signedIn({ ...testUser, email_verified: false, email_verification_required: true }));
    renderApp('/settings');

    expect(
      await screen.findByText(/Confirma tu correo para guardar tu progreso y reportar errores/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reenviar el enlace' })).toBeInTheDocument();
  });
});
