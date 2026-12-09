import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';

import { useApplyPreferences } from '../hooks/useApplyPreferences';
import { bootstrapSession } from '../services/session';

export function AppProviders({ client, children }: { client: QueryClient; children: ReactNode }) {
  useApplyPreferences();

  useEffect(() => {
    // Recupera la sesión desde la cookie httpOnly (una sola petición aunque
    // StrictMode ejecute el efecto dos veces).
    void bootstrapSession();
  }, []);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
