import { defineConfig } from 'vitest/config';

// El protocolo y el controlador de la página no necesitan WebGL: el visor se sustituye por
// un doble y la página real se prueba con Playwright (tests/e2e/specs/viewer-bridge.spec.ts).
export default defineConfig({
  test: {
    environment: 'node',
    restoreMocks: true,
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/page/main.ts', 'src/page/decoders.ts'],
      thresholds: { statements: 90, branches: 85, functions: 90, lines: 90 },
    },
  },
});
