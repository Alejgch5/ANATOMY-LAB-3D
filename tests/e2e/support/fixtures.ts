import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/**
 * `test` con diagnóstico automático del navegador: guarda los errores de consola y de página,
 * las peticiones fallidas y las respuestas HTTP de error y, si la prueba falla, los imprime en
 * la salida (visibles en el registro de la CI sin descargar artefactos) y los adjunta al
 * informe.
 */
// Mensajes de consola de una infracción de la CSP en Chromium, Firefox y WebKit.
const CSP_CONSOLE = /Content[ -]Security[ -]Policy/i;

export const test = base.extend<{ browserDiagnostics: void; cspGuard: void }>({
  /**
   * Con E2E_FAIL_ON_CSP=1 (la web de producción servida por Nginx con su Content-Security-Policy,
   * ADR 0052), la prueba falla si la página infringe la CSP: así se comprueba que la política no
   * rompe nada (visor, decodificadores, workers) en cada navegador.
   *
   * Una excepción exacta: en WebKit, Playwright inserta `<style>body {}</style>` antes de **cada
   * captura** para sincronizar las animaciones (`shouldToggleStyleSheetToSyncAnimations` de
   * Playwright 1.65), y WebKit le aplica la CSP de la página. Ese estilo no es de la aplicación:
   * se cuentan uno a uno con un MutationObserver y solo se disculpan tantos estilos en línea
   * bloqueados como estilos de Playwright se vieron. Cualquier otro `<style>` añadido a la página
   * o cualquier otra infracción hace fallar la prueba.
   */
  cspGuard: [
    async ({ page }, use) => {
      if (process.env.E2E_FAIL_ON_CSP !== '1') {
        await use();
        return;
      }
      const violations: string[] = [];
      let harnessStyles = 0;
      let blockedInlineStyles = 0;
      const consoleInlineStyles: string[] = [];
      // Se informa al momento (sobrevive a las navegaciones de la prueba).
      await page.exposeFunction('__e2eCsp', (kind: string, detail: string) => {
        if (kind === 'harness-style') harnessStyles += 1;
        else if (kind === 'inline-style') blockedInlineStyles += 1;
        else violations.push(detail);
      });
      await page.addInitScript(() => {
        const report = (kind: string, detail = '') =>
          void (window as unknown as { __e2eCsp: (k: string, d: string) => Promise<void> })
            .__e2eCsp(kind, detail)
            .catch(() => undefined);
        new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (node.nodeName !== 'STYLE') continue;
              const text = (node.textContent ?? '').trim();
              if (text === 'body {}') report('harness-style');
              else report('violation', `<style> añadido a la página: «${text.slice(0, 120)}»`);
            }
          }
        }).observe(document, { childList: true, subtree: true });
        document.addEventListener('securitypolicyviolation', (event) => {
          if (event.blockedURI === 'inline' && event.violatedDirective.startsWith('style-src')) {
            report('inline-style');
          } else {
            const source = event.sourceFile ? ` (${event.sourceFile}:${event.lineNumber})` : '';
            report(
              'violation',
              `${event.violatedDirective} ← ${event.blockedURI || 'en línea'}${source}`,
            );
          }
        });
      });
      page.on('console', (message) => {
        const text = message.text();
        if (!CSP_CONSOLE.test(text)) return;
        if (/inline style|apply a stylesheet|style-src/i.test(text)) consoleInlineStyles.push(text);
        else violations.push(text);
      });
      await use();
      // Los últimos avisos llegan de forma asíncrona.
      await page.waitForTimeout(100).catch(() => undefined);
      const problems = [...violations];
      if (blockedInlineStyles > harnessStyles) {
        problems.push(
          `${blockedInlineStyles - harnessStyles} estilos en línea bloqueados que no son de Playwright`,
        );
      }
      if (consoleInlineStyles.length > harnessStyles) {
        problems.push(...consoleInlineStyles.slice(harnessStyles));
      }
      if (problems.length > 0) {
        throw new Error(`La página infringe la Content-Security-Policy:\n${problems.join('\n')}`);
      }
    },
    { auto: true },
  ],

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
