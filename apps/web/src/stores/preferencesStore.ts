import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'dark' | 'light';
export type Locale = 'es' | 'en';

export const PREFERENCES_STORAGE_KEY = 'alab-preferences';

interface PreferencesState {
  theme: Theme;
  locale: Locale;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;
}

/**
 * Preferencias de interfaz persistidas en localStorage. El modo oscuro es el
 * predeterminado (opción destacada del producto) y el español el idioma principal.
 */
export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'dark',
      locale: 'es',
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      setLocale: (locale) => set({ locale }),
    }),
    {
      name: PREFERENCES_STORAGE_KEY,
      version: 1,
      partialize: ({ theme, locale }) => ({ theme, locale }),
    },
  ),
);

/** Acceso fuera de React (p. ej., para la cabecera Accept-Language). */
export const getLocale = (): Locale => usePreferencesStore.getState().locale;
