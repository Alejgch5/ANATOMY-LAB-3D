# 0006. Contrato OpenAPI y cliente TypeScript generado

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

La web y la app móvil deben usar la API sin desincronizarse. Escribir los tipos a mano
duplica información y los errores aparecen en tiempo de ejecución. El documento maestro
exige documentación OpenAPI.

## Alternativas

1. **Tipos escritos a mano** en `packages/shared-types`: duplicación y deriva.
2. **Generador de cliente completo** (openapi-generator, orval): mucho código generado y
   más dependencias.
3. **Tipos generados con openapi-typescript y cliente ligero openapi-fetch.**
4. **GraphQL:** cambiaría la arquitectura REST exigida.

## Decisión

- drf-spectacular genera el esquema (`--validate --fail-on-warn`), que se versiona en
  `packages/api-client/openapi/schema.yaml`.
- `pnpm api:generate` genera `src/generated/schema.ts` con openapi-typescript.
- `@anatomy-lab/api-client` expone el cliente tipado (openapi-fetch), `ApiError` y alias de
  tipos.
- La CI falla si el esquema o los tipos no coinciden con el código.

## Justificación

Una sola fuente de verdad: el código del backend. Un cambio incompatible rompe la
compilación del cliente en lugar de fallar ante el usuario. El cliente es pequeño y
reutilizable en la app móvil.

## Consecuencias

- Cada cambio de la API incluye el esquema y los tipos regenerados
  ([API_SPECIFICATION](../API_SPECIFICATION.md#regenerar-el-contrato)).
- `packages/shared-types` queda solo para tipos que no procedan de la API.
