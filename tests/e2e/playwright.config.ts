import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas E2E contra el stack completo ya levantado (por defecto, el de Docker
 * Compose: docker compose up -d --wait). Ver docs/TESTING.md.
 *
 * Variables opcionales:
 *  - E2E_BASE_URL: URL de la aplicación web (por defecto http://localhost:5173).
 *  - E2E_CHROMIUM_EXECUTABLE: Chromium ya instalado que se usa en lugar del que
 *    descarga `playwright install` (entornos sin acceso a la descarga).
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const executablePath = process.env.E2E_CHROMIUM_EXECUTABLE || undefined;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './specs',
  // Comparten base de datos y límites de peticiones del backend: una sola tanda.
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    locale: 'es-ES',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          executablePath,
          // WebGL por software (SwiftShader) para el visor 3D en máquinas sin GPU, como CI.
          args: [
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
});
