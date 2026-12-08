import { beforeEach, describe, expect, it } from 'vitest';

import indexHtml from '../../index.html?raw';
import { usePreferencesStore } from '../stores/preferencesStore';

// Script en línea de index.html que aplica el tema y el idioma antes de pintar.
const inlineScript = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1] ?? '';

function runInlineScript(): void {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- código propio de index.html
  const run = new Function(inlineScript) as () => void;
  run();
}

describe('script de arranque de index.html', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.documentElement.lang = 'es';
  });

  it('existe', () => {
    expect(inlineScript).toContain('alab-preferences');
  });

  it('sin preferencias guardadas aplica el tema oscuro', () => {
    localStorage.clear();
    runInlineScript();
    expect(document.documentElement).toHaveClass('dark');
    expect(document.documentElement.lang).toBe('es');
  });

  it('entiende el formato que guarda el store de preferencias', () => {
    usePreferencesStore.getState().setTheme('light');
    usePreferencesStore.getState().setLocale('en');

    runInlineScript();

    expect(document.documentElement).not.toHaveClass('dark');
    expect(document.documentElement.lang).toBe('en');
  });

  it('si los datos guardados están dañados usa el tema oscuro', () => {
    localStorage.setItem('alab-preferences', '{no es json');
    runInlineScript();
    expect(document.documentElement).toHaveClass('dark');
  });
});
