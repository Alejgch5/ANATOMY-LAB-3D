# 0009. Formato uniforme de errores `{code, detail, errors?}`

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

Por defecto, DRF devuelve errores con formas distintas (`{detail}`, `{campo: [...]}`,
listas), simplejwt añade las suyas y Django responde en HTML a los 404 y 500. Los clientes
necesitan una forma única, códigos estables para su lógica y mensajes traducidos.

## Alternativas

1. **Formato por defecto de DRF:** obliga a cada cliente a interpretar varias formas.
2. **RFC 9457 (Problem Details, `application/problem+json`):** estándar, pero con campos
   (`type`, `title`, `instance`) que hoy no aportan y sin convención para errores por campo.
3. **Formato propio `{code, detail, errors?}`.**

## Decisión

- `apps/core/exceptions.py` convierte toda excepción de DRF al formato:
  - `code` estable y no traducido;
  - `detail` en el idioma de `Accept-Language`;
  - `errors` por campo, solo en `validation_error`.
- `handler400/403/404/500` responden en JSON con el mismo formato bajo `/api/` y en HTML en
  el resto.
- El esquema OpenAPI documenta `ErrorResponse`; `@anatomy-lab/api-client` lo modela con
  `ApiError` y `API_ERROR_CODES`.

## Justificación

Es la forma más simple que cubre lo que necesitan los clientes (lógica por código, mensajes
listos para mostrar y errores por campo para los formularios). Si en el futuro hace falta
interoperar con RFC 9457, la correspondencia es directa (`code` → `type`, `detail` →
`detail`).

## Consecuencias

- Los endpoints nuevos deben lanzar excepciones de DRF para heredar el formato.
- Con `DEBUG=True`, Django muestra su página de depuración HTML para rutas inexistentes; con
  `DEBUG=False` se aplica el formato (verificado por pruebas).
- La tabla de códigos se mantiene en [API_SPECIFICATION](../API_SPECIFICATION.md#errores).
