import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/**
 * `test` con diagnóstico automático del navegador: guarda los errores de consola y de página,
 * las peticiones fallidas y las respuestas HTTP de error y, si la prueba falla, los imprime en
 * la salida (visibles en el registro de la CI sin descargar artefactos) y los adjunta al
 * informe.
 */
export const test = base.extend<{ browserDiagnostics: void }>({
  browserDiagnostics: [
    async ({ page }, use, testInfo) => {
      // Cuenta los borrados del lienzo WebGL (uno o más por fotograma pintado): permite saber,
      // si la imagen no se estabiliza, si el visor sigue pintando (support/viewer.ts).
      await page.addInitScript(() => {
        const counters = { clears: 0 };
        Object.defineProperty(window, '__e2eWebgl', { value: counters });
        for (const context of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
          if (!context) continue;
          const clear = context.prototype.clear;
          context.prototype.clear = function (this: WebGLRenderingContext, mask: number) {
            counters.clears += 1;
            clear.call(this, mask);
          };
        }
      });
      const lines: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') {
          lines.push(`[console.${message.type()}] ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => lines.push(`[pageerror] ${error.message}`));
      page.on('requestfailed', (request) =>
        lines.push(
          `[requestfailed] ${request.method()} ${request.url()} ${request.failure()?.errorText ?? ''}`,
        ),
      );
      page.on('response', (response) => {
        if (response.status() >= 400) {
          lines.push(
            `[http ${response.status()}] ${response.request().method()} ${response.url()}`,
          );
        }
      });
      await use();
      if (testInfo.status !== testInfo.expectedStatus) {
        const body = lines.length > 0 ? lines.join('\n') : '(sin errores registrados)';
        console.log(
          `\n--- Diagnóstico del navegador · ${testInfo.titlePath.join(' › ')}\n${body}\n`,
        );
        await testInfo.attach('diagnostico-navegador.txt', { body, contentType: 'text/plain' });
      }
    },
    { auto: true },
  ],
});
