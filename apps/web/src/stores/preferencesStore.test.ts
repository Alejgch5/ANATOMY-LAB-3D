import { describe, expect, it } from 'vitest';

import { PREFERENCES_STORAGE_KEY, getLocale, usePreferencesStore } from './preferencesStore';

describe('preferencesStore', () => {
  it('usa por defecto el tema oscuro y el español', () => {
    expect(usePreferencesStore.getState()).toMatchObject({ theme: 'dark', locale: 'es' });
    expect(getLocale()).toBe('es');
  });

  it('alterna el tema', () => {
    usePreferencesStore.getState().toggleTheme();
    expect(usePreferencesStore.getState().theme).toBe('light');
    usePreferencesStore.getState().toggleTheme();
    expect(usePreferencesStore.getState().theme).toBe('dark');
  });

  it('guarda solo el tema y el idioma en localStorage', () => {
    usePreferencesStore.getState().setTheme('light');
    usePreferencesStore.getState().setLocale('en');

    expect(JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? 'null')).toEqual({
      state: { theme: 'light', locale: 'en' },
      version: 1,
    });
    expect(getLocale()).toBe('en');
  });
});
