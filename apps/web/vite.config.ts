/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';

import { viewerAssets } from './vite-plugins/viewerAssets.ts';

// Un único archivo .env en la raíz del monorepositorio para backend y frontend.
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, repoRoot, ''), ...process.env };
  const apiProxyTarget = env.API_PROXY_TARGET ?? 'http://localhost:8000';
  const usePolling = env.VITE_USE_POLLING === 'true';

  // El navegador habla siempre con el mismo origen; Vite reenvía /api al backend.
  // changeOrigin=false conserva el Host original (localhost:5173) para que Django
  // genere URLs absolutas correctas y la cookie del refresh token sea de este origen.
  const proxy: Record<string, ProxyOptions> = {
    '/api': { target: apiProxyTarget, changeOrigin: false, xfwd: true },
  };

  return {
    envDir: repoRoot,
    plugins: [
      react(),
      tailwindcss(),
      // Decodificadores del visor desde el propio origen y modelos de desarrollo (no van al build).
      viewerAssets({ devAssetsDir: fileURLToPath(new URL('./dev-assets', import.meta.url)) }),
    ],
    server: {
      port: 5173,
      strictPort: true,
      proxy,
      // Necesario con Docker sobre NTFS (Windows): allí no llegan eventos de archivos.
      watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
    },
    preview: { port: 4173, strictPort: true, proxy },
    build: {
      target: 'es2022',
      sourcemap: true,
      // El fragmento del visor (Three.js y React Three Fiber, el stack obligatorio, más la
      // guía de actividades de la Fase 5) mide 1,20 MB sin comprimir (329 kB con gzip) y solo
      // se descarga al abrir el visor. El límite deja un margen sobre lo medido para detectar
      // crecimientos inesperados.
      chunkSizeWarningLimit: 1300,
    },
    test: {
      environment: 'jsdom',
      // jsdom simula el origen del servidor de desarrollo. El fetch de Node no resuelve
      // URL relativas (el navegador sí), por eso las pruebas usan un origen absoluto.
      environmentOptions: { jsdom: { url: 'http://localhost:5173/' } },
      env: { VITE_API_BASE_URL: 'http://localhost:5173' },
      setupFiles: ['./src/test/setup.ts'],
      // El CSS no se procesa en las pruebas, salvo el importado como texto (?raw), que
      // usa src/styles/contrast.test.ts para medir el contraste de los tokens.
      css: { include: [/\.css\?raw$/] },
      restoreMocks: true,
      unstubGlobals: true,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        // ViewerCanvas.tsx necesita WebGL real (jsdom no lo tiene): lo cubren las pruebas E2E.
        exclude: [
          'src/test/**',
          'src/main.tsx',
          'src/**/*.test.{ts,tsx}',
          'src/features/viewer/ViewerCanvas.tsx',
        ],
        // Umbral mínimo: la integración continua falla si la cobertura baja de aquí.
        thresholds: { statements: 90, branches: 85, functions: 90, lines: 90 },
      },
    },
  };
});
