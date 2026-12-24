import { fireEvent, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import AccountScreen from '../../../app/(tabs)/account';
import { establishSession } from '../../services/session';
import { usePreferences } from '../../stores/preferences';
import { useSessionStore } from '../../stores/session';
import { useSyncStore } from '../../stores/sync';
import { mockFetch } from '../../test/fetch';
import { session } from '../../test/fixtures';
import { fileSystemMock, secureStoreMock } from '../../test/mocks';
import { renderWithClient, resetRouter, router } from '../../test/render';
import type * as RenderHelpers from '../../test/render';

jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
}));

/** Responde al diálogo de confirmación pulsando el botón del estilo dado. */
function answerAlerts(style: AlertButton['style']) {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.style === style)?.onPress?.();
  });
}

beforeEach(() => {
  fileSystemMock().reset();
  secureStoreMock().reset();
  resetRouter();
  usePreferences.setState({ locale: 'es', theme: 'system', quality: 'LOW' });
});

describe('cuenta', () => {
  it('sin sesión ofrece iniciarla', async () => {
    useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
    await renderWithClient(<AccountScreen />);

    await fireEvent.press(screen.getByTestId('open-login'));

    expect(router.push).toHaveBeenCalledWith('/login');
  });

  it('con sesión permite cerrarla, tras confirmarlo', async () => {
    await establishSession(session());
    const fetch = mockFetch().on('POST', '/api/v1/auth/native/logout/', { status: 204 });
    const alert = answerAlerts('destructive');
    await renderWithClient(<AccountScreen />);
    expect(
      screen.getByText('Sesión iniciada como estudiante.ficticia@example.com'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('logout'));

    expect(alert).toHaveBeenCalledWith(
      'Cerrar sesión',
      '¿Quieres cerrar la sesión en este dispositivo?',
      expect.any(Array),
    );
    expect(fetch.calls.map((call) => call.path)).toContain('/api/v1/auth/native/logout/');
    expect(await screen.findByTestId('open-login')).toBeOnTheScreen();
  });

  it('un toque por error en «Cerrar sesión» no la cierra: se cancela', async () => {
    await establishSession(session());
    const fetch = mockFetch().on('POST', '/api/v1/auth/native/logout/', { status: 204 });
    answerAlerts('cancel');
    await renderWithClient(<AccountScreen />);

    await fireEvent.press(screen.getByTestId('logout'));

    expect(fetch.calls.map((call) => call.path)).not.toContain('/api/v1/auth/native/logout/');
    expect(screen.getByTestId('logout')).toBeOnTheScreen();
    expect(screen.queryByTestId('open-login')).toBeNull();
  });

  it('el plan tiene su sitio reservado mientras no llega (sin saltos al reconectar)', async () => {
    // Sin respuesta del plan (p. ej., sin conexión): el hueco ocupa su lugar.
    await establishSession(session());
    mockFetch();
    await renderWithClient(<AccountScreen />);

    const hidden = { includeHiddenElements: true };
    expect(screen.getByTestId('my-plan-placeholder', hidden)).toBeOnTheScreen();
    // Es solo espacio: los lectores de pantalla no lo anuncian.
    expect(screen.queryByTestId('my-plan-placeholder')).toBeNull();
    expect(screen.queryByTestId('my-plan')).toBeNull();
  });

  it('con sesión muestra el plan y de dónde viene, sin vender nada', async () => {
    await establishSession(session());
    mockFetch().on('GET', '/api/v1/billing/me/', {
      body: {
        plan: 'PLUS',
        source: 'INSTITUTION',
        features: ['FUNDAMENTAL_CONTENT', 'COMPLEMENTARY_CONTENT'],
        subscription: null,
        institutions: [
          {
            id: '50000000-0000-4000-8000-000000000001',
            name: '[FICTICIO] Universidad de Ejemplo',
            license: { starts_on: '2026-12-01', ends_on: null, includes_plus: true },
          },
        ],
        billing_available: false,
      },
    });
    await renderWithClient(<AccountScreen />);

    const plan = await screen.findByTestId('my-plan');
    expect(plan).toHaveTextContent(/Plan Plus/);
    expect(plan).toHaveTextContent(/Incluido en la licencia de tu institución/);
    expect(screen.queryByTestId('my-plan-placeholder', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText(/Hazte Plus|Comprar|Suscríbete/)).toBeNull();
  });

  it('una suscripción muestra hasta cuándo dura', async () => {
    await establishSession(session());
    mockFetch().on('GET', '/api/v1/billing/me/', {
      body: {
        plan: 'PLUS',
        source: 'SUBSCRIPTION',
        features: ['FUNDAMENTAL_CONTENT'],
        subscription: {
          plan: 'PLUS',
          provider: 'simulated',
          status: 'ACTIVE',
          current_period_end: '2027-01-21T10:00:00Z',
          access_until: '2027-01-21T10:00:00Z',
          cancel_at_period_end: false,
          created_at: '2026-12-22T10:00:00Z',
        },
        institutions: [],
        billing_available: true,
      },
    });
    await renderWithClient(<AccountScreen />);

    expect(await screen.findByTestId('my-plan')).toHaveTextContent(/Hasta el 21\/01\/2027/);
  });

  it('antes de cerrar la sesión avisa del progreso sin enviar', async () => {
    await establishSession(session());
    useSyncStore.setState({ pending: 2 });
    await renderWithClient(<AccountScreen />);

    expect(screen.getByTestId('pending-before-logout')).toHaveTextContent(
      /Tienes 2 avances sin enviar/,
    );
    useSyncStore.setState({ pending: 0 });
  });

  it('cambia el idioma, el tema y el detalle de los modelos', async () => {
    useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
    await renderWithClient(<AccountScreen />);

    await fireEvent.press(screen.getByTestId('setting-quality-MEDIUM'));
    await fireEvent.press(screen.getByTestId('setting-theme-dark'));
    await fireEvent.press(screen.getByTestId('setting-language-en'));

    expect(usePreferences.getState()).toMatchObject({
      locale: 'en',
      theme: 'dark',
      quality: 'MEDIUM',
    });
    expect(screen.getByText('Settings')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'English' })).toBeSelected();
  });
});
