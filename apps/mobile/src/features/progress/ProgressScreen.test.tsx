import { screen } from '@testing-library/react-native';

import ProgressScreen from '../../../app/(tabs)/progress';
import { useSessionStore } from '../../stores/session';
import { mockFetch } from '../../test/fetch';
import { USER } from '../../test/fixtures';
import { renderWithClient } from '../../test/render';
import type * as RenderHelpers from '../../test/render';

jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
}));

const totals = { available: 2, in_progress: 1, completed: 1 };

describe('progreso académico', () => {
  it('sin sesión invita a iniciarla', async () => {
    useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });

    await renderWithClient(<ProgressScreen />);

    expect(screen.getByText('Inicia sesión para guardar y ver tu progreso.')).toBeOnTheScreen();
  });

  it('muestra las estructuras vistas, estudiadas y dominadas', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'token' });
    mockFetch().on('GET', '/api/v1/progress/dashboard/', {
      body: {
        continue: [],
        recent: [],
        recommendations: [],
        totals: {
          LESSON: totals,
          TOUR: totals,
          DISSECTION: { ...totals, in_progress: 0, completed: 0 },
        },
        structures: { seen: 12, studied: 5, mastered: 2 },
      },
    });

    await renderWithClient(<ProgressScreen />);

    expect(await screen.findByLabelText('Vistas: 12')).toBeOnTheScreen();
    expect(screen.getByLabelText('Estudiadas: 5')).toBeOnTheScreen();
    expect(screen.getByLabelText('Dominadas: 2')).toBeOnTheScreen();
    expect(screen.getByLabelText('Completadas: 2')).toBeOnTheScreen();
  });

  it('sin conexión explica que el panel la necesita', async () => {
    useSessionStore.setState({ status: 'offline', user: USER, accessToken: null });

    await renderWithClient(<ProgressScreen />);

    expect(screen.getByText('Esta función necesita conexión a Internet.')).toBeOnTheScreen();
  });
});
