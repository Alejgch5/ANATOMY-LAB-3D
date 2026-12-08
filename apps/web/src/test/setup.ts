import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

import { queryClient } from '../services/queryClient';
import { usePreferencesStore } from '../stores/preferencesStore';
import { useSessionStore } from '../stores/sessionStore';

// Estado inicial de los stores, para que ninguna prueba dependa de otra.
const initialPreferences = usePreferencesStore.getInitialState();
const initialSession = useSessionStore.getInitialState();

beforeEach(() => {
  localStorage.clear();
  usePreferencesStore.setState(initialPreferences, true);
  useSessionStore.setState(initialSession, true);
  document.documentElement.className = 'dark';
  document.documentElement.lang = 'es';
});

afterEach(() => {
  // Sin `globals: true`, Testing Library no desmonta automáticamente.
  cleanup();
  queryClient.clear();
});
