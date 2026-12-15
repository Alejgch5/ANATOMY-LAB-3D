import { defineConfig, devices, type Project } from '@playwright/test';

/**
 * Pruebas E2E contra el stack completo ya levantado (por defecto, el de Docker
 * Compose: docker compose up -d --wait). Ver docs/TESTING.md.
 *
 * Variables opcionales:
 *  - E2E_BASE_URL: URL de la aplicación web (por defecto http://localhost:5173).
 *  - E2E_CHROMIUM_EXECUTABLE: Chromium ya instalado que se usa en lugar del que
 *    descarga `playwright install` (entornos sin acceso a la descarga).
 *  - E2E_HEADED: abre Firefox con ventana (en la CI, sobre Xvfb) para tener WebGL sin GPU.
 *  - E2E_BROWSERS: navegadores separados por comas (chromium, firefox, webkit). Por defecto,
 *    solo Chromium: en local se prueba con Chromium y la CI de GitHub Actions ejecuta los
 *    tres (decisión del responsable del 13-12-2026).
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const executablePath = process.env.E2E_CHROMIUM_EXECUTABLE || undefined;
const isCI = Boolean(process.env.CI);
const browsers = (process.env.E2E_BROWSERS ?? 'chromium')
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean);

const PROJECTS: Record<string, Project> = {
  chromium: {
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      launchOptions: {
        executablePath,
        // WebGL por software (SwiftShader) para el visor 3D en máquinas sin GPU, como CI.
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      },
    },
  },
  firefox: {
    name: 'firefox',
    use: {
      ...devices['Desktop Firefox'],
      // Sin interfaz, Firefox no encuentra un controlador GL en una máquina sin GPU: la CI lo
      // ejecuta con ventana sobre Xvfb (E2E_HEADED=1) y WebGL por software (Mesa).
      headless: !process.env.E2E_HEADED,
      launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } },
      // Las instantáneas del DOM de la traza cierran el proceso de contenido de Firefox
      // (SIGSEGV) en la auditoría de axe de /learning y de la ficha, con cualquier regla; un
      // Firefox lanzado sin la instrumentación del ejecutor la supera (diagnóstico del
      // 15-12-2026). Se conserva la traza (acciones, red, capturas) sin instantáneas.
      trace: { mode: 'retain-on-failure', snapshots: false },
    },
  },
  webkit: { name: 'webkit', use: { ...devices['Desktop Safari'] } },
};

const unknown = browsers.filter((name) => !(name in PROJECTS));
if (unknown.length > 0) {
  throw new Error(`E2E_BROWSERS: navegadores desconocidos (${unknown.join(', ')})`);
}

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
  projects: browsers.map((name) => PROJECTS[name] as Project),
});
