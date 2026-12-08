import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Generar y comprimir los modelos lleva unos segundos.
    testTimeout: 60_000,
  },
});
