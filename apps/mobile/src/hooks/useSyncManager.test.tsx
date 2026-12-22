import { renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { queryClient } from '../services/queryClient';
import { refreshSyncStatus, resumeSync, syncProgress } from '../services/sync';
import { useSessionStore } from '../stores/session';
import { USER } from '../test/fixtures';
import { networkMock } from '../test/mocks';
import { useSyncManager } from './useSyncManager';

jest.mock('../services/sync', () => ({
  refreshSyncStatus: jest.fn(),
  resumeSync: jest.fn(() => Promise.resolve()),
  syncProgress: jest.fn(() => Promise.resolve()),
}));

const network = networkMock();

beforeEach(() => {
  network.reset();
  jest.clearAllMocks();
  useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
});

describe('gestor de la sincronización', () => {
  it('envía al abrir sesión y actualiza el estado si cambia el usuario', async () => {
    await renderHook(() => useSyncManager());
    expect(refreshSyncStatus).toHaveBeenCalledTimes(1);

    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    expect(syncProgress).toHaveBeenCalledTimes(1);
    expect(refreshSyncStatus).toHaveBeenCalledTimes(2);

    // Renovar el token no es un cambio de usuario ni una sesión nueva.
    useSessionStore.setState({ accessToken: 'otro' });
    expect(syncProgress).toHaveBeenCalledTimes(1);
    expect(refreshSyncStatus).toHaveBeenCalledTimes(2);
  });

  it('al recuperar la conexión reanuda el envío y compara las descargas', async () => {
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { unmount } = await renderHook(() => useSyncManager());

    network.set({ type: 'NONE', isConnected: false, isInternetReachable: false });
    expect(resumeSync).not.toHaveBeenCalled();
    network.set({ type: 'WIFI', isConnected: true, isInternetReachable: true });
    expect(resumeSync).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['offline', 'packs'] });

    await unmount();
    expect(network.listeners()).toBe(0);
    invalidate.mockRestore();
  });

  it('al volver a la app reanuda el envío', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove };
    });
    const { unmount } = await renderHook(() => useSyncManager());

    for (const listener of listeners) listener('background');
    expect(resumeSync).not.toHaveBeenCalled();
    for (const listener of listeners) listener('active');
    expect(resumeSync).toHaveBeenCalledTimes(1);

    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
