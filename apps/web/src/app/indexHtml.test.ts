import { beforeEach, describe, expect, it } from 'vitest';

import indexHtml from '../../index.html?raw';
import themeInit from '../../public/theme-init.js?raw';
import { usePreferencesStore } from '../stores/preferencesStore';

// Script de index.html que aplica el tema y el idioma antes de pintar. Es un archivo y no un
// script en línea: la Content-Security-Policy de producción no admite scripts en línea.
function runInlineScript(): void {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- código propio de la web
  const run = new Function(themeInit) as () => void;
  run();
}

describe('script de arranque de index.html', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.documentElement.lang = 'es';
  });

  it('existe y se carga antes de pintar, sin scripts en línea', () => {
    expect(themeInit).toContain('alab-preferences');
    // Síncrono y en <head>: sin async ni defer, antes del primer pintado.
    const head = /<head>([\s\S]*?)<\/head>/.exec(indexHtml)?.[1] ?? '';
    expect(head).toContain('<script src="/theme-init.js"></script>');
    // Ningún <script> con código dentro (la CSP los bloquearía).
    expect(indexHtml).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>\s*\S/);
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
