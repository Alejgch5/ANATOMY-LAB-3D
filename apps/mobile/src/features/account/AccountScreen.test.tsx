import { fireEvent, screen } from '@testing-library/react-native';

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

  it('con sesión permite cerrarla', async () => {
    await establishSession(session());
    const fetch = mockFetch().on('POST', '/api/v1/auth/native/logout/', { status: 204 });
    await renderWithClient(<AccountScreen />);
    expect(
      screen.getByText('Sesión iniciada como estudiante.ficticia@example.com'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('logout'));

    expect(fetch.calls.map((call) => call.path)).toContain('/api/v1/auth/native/logout/');
    expect(await screen.findByTestId('open-login')).toBeOnTheScreen();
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
