import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createFileStorage } from '../services/fileStorage';

export type Locale = 'es' | 'en';
export type ThemePreference = 'system' | 'light' | 'dark';
/** Nivel de detalle de los modelos en el móvil: el alto no se ofrece (ADR 0041). */
export type ModelQuality = 'LOW' | 'MEDIUM';

export interface PreferencesState {
  locale: Locale;
  theme: ThemePreference;
  quality: ModelQuality;
  setLocale: (locale: Locale) => void;
  setTheme: (theme: ThemePreference) => void;
  setQuality: (quality: ModelQuality) => void;
}

/** Idioma inicial: el del dispositivo si es español o inglés; si no, español. */
export function initialLocale(deviceLanguages: readonly (string | null | undefined)[]): Locale {
  for (const language of deviceLanguages) {
    const code = language?.toLowerCase().slice(0, 2);
    if (code === 'es' || code === 'en') return code;
  }
  return 'es';
}

export function createPreferencesStore(
  locale: Locale,
  storage = createFileStorage('preferences.json'),
) {
  return create<PreferencesState>()(
    persist(
      (set) => ({
        locale,
        theme: 'system',
        quality: 'LOW',
        setLocale: (value) => set({ locale: value }),
        setTheme: (value) => set({ theme: value }),
        setQuality: (value) => set({ quality: value }),
      }),
      {
        name: 'preferences',
        version: 1,
        storage: createJSONStorage(() => storage),
        partialize: ({ locale: l, theme, quality }) => ({ locale: l, theme, quality }),
      },
    ),
  );
}

// Instancia de la app: idioma inicial del dispositivo; después, el que elija el usuario.
export const usePreferences = createPreferencesStore(
  initialLocale(getLocales().map((locale) => locale.languageCode)),
);
