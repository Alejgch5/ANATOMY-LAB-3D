# 0003. TypeScript 6.0 en todo el código TypeScript

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El documento maestro exige TypeScript en modo estricto. La versión actual es la 6.0, pero
algunas herramientas aún declaran compatibilidad solo con la 5.x; en concreto,
`openapi-typescript` 7.x declara `typescript@^5` como dependencia par.

## Alternativas

1. **TypeScript 5.9 en todo el repositorio:** sin avisos de dependencias, pero empezaría el
   proyecto con una versión ya superada.
2. **TypeScript 6.0 en todo el repositorio**, aceptando la dependencia par de
   `openapi-typescript` tras verificar que funciona.
3. **Versiones mixtas** (5.9 solo en `api-client`): posible con pnpm, pero añade
   incoherencia.

## Decisión

`typescript ~6.0.3` en todos los paquetes y `peerDependencyRules.allowedVersions` en
`pnpm-workspace.yaml` para `openapi-typescript`.

## Justificación

Se verificó que `openapi-typescript` 7.13 funciona con TypeScript 6.0: la regeneración es
reproducible (sin diferencias con el archivo versionado) y el `typecheck` de todos los
paquetes pasa. ESLint con typescript-eslint, Vite
y Vitest funcionan con la 6.0.

## Consecuencias

- Si una versión futura de `openapi-typescript` fallase con TypeScript 6, la alternativa 3
  es la salida inmediata.
- Se retirará la excepción de `pnpm-workspace.yaml` cuando la herramienta declare
  compatibilidad.
- La adopción de un TypeScript posterior se evaluará cuando lo admitan las herramientas del
  proyecto.
