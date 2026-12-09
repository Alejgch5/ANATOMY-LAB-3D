import { defineConfig } from 'vitest/config';

// El núcleo no necesita navegador: escena, raycasting y matemáticas de Three.js
// funcionan en Node. Lo que depende de WebGL o del DOM se inyecta (adaptadores).
export default defineConfig({
  test: {
    environment: 'node',
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts', 'src/adapters/**'],
      thresholds: { statements: 90, branches: 85, functions: 90, lines: 90 },
    },
  },
});
