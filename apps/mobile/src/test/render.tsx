import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

/** Medidas de pantalla fijas: en las pruebas no hay sistema que las dé. */
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** Router simulado: las pruebas comprueban a dónde se navega. */
export const router = {
  push: jest.fn(),
  replace: jest.fn(),
  setParams: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
};

export function resetRouter(): void {
  for (const fn of Object.values(router)) fn.mockClear();
}

/**
 * Renderiza con un cliente de consultas propio de la prueba o, para probar lo que invalidan los
 * servicios (la sincronización invalida el progreso), con el de la app (``queryClient``, que la
 * prueba debe vaciar al terminar).
 */
export async function renderWithClient(ui: ReactElement, shared?: QueryClient) {
  const client =
    shared ??
    new QueryClient({
      // Sin temporizadores de limpieza: el proceso de Jest debe poder terminar al acabar.
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
  return { client, ...(await render(ui, { wrapper })) };
}
