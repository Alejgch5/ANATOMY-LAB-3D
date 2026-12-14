# 0035. E2E en Chromium, Firefox y WebKit en la CI

- Estado: Aceptada (decisión del responsable del proyecto del 13-12-2026)
- Fecha: 2026-12-14

## Problema

Las E2E solo se ejecutaban en Chromium porque el entorno de desarrollo en la nube no puede
descargar Firefox ni WebKit de Playwright (la red lo bloquea). El responsable decidió usar
Chromium en local, ejecutar los tres navegadores en GitHub Actions y no forzar las descargas
bloqueadas, documentando las limitaciones reales.

## Decisión

- `E2E_BROWSERS` elige los navegadores (por defecto, solo Chromium). Chromium usa WebGL por
  software (SwiftShader) y Firefox arranca con `webgl.force-enabled` para tener WebGL sin GPU.
- La CI ejecuta las mismas E2E en una matriz de tres trabajos (`E2E chromium`, `E2E firefox`,
  `E2E webkit`), sin cancelación cruzada y con los informes de cada navegador por separado.

## Consecuencias

- Las diferencias entre navegadores solo se ven en la CI: se corrigen allí, sin desactivar
  pruebas.
- WebGL por software en la CI no mide el rendimiento real (ADR 0027).
