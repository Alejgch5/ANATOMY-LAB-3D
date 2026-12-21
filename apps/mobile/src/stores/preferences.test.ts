import { File, Paths } from 'expo-file-system';

import { createFileStorage } from '../services/fileStorage';
import { fileSystemMock } from '../test/mocks';
import { createPreferencesStore, initialLocale } from './preferences';

beforeEach(() => fileSystemMock().reset());

describe('preferencias', () => {
  it('el idioma inicial es el del dispositivo si es español o inglés', () => {
    expect(initialLocale(['en-US'])).toBe('en');
    expect(initialLocale([null, 'es'])).toBe('es');
    expect(initialLocale(['fr', 'de'])).toBe('es');
    expect(initialLocale([])).toBe('es');
  });

  it('se guardan en un archivo y se recuperan al volver a abrir la app', () => {
    const store = createPreferencesStore('es');
    store.getState().setLocale('en');
    store.getState().setTheme('light');
    store.getState().setQuality('MEDIUM');

    const reopened = createPreferencesStore('es');
    expect(reopened.getState()).toMatchObject({ locale: 'en', theme: 'light', quality: 'MEDIUM' });
    expect(new File(Paths.document, 'preferences.json').exists).toBe(true);
  });

  it('un archivo dañado no impide arrancar', () => {
    const file = new File(Paths.document, 'roto.json');
    file.create();
    file.writeSync('{no es json');
    const storage = createFileStorage('roto.json');

    expect(storage.getItem('x')).toBeNull();
    storage.setItem('x', '1');
    expect(storage.getItem('x')).toBe('1');
    storage.removeItem('x');
    expect(storage.getItem('x')).toBeNull();
  });
});
