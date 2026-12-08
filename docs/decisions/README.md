# Registro de decisiones de arquitectura (ADR)

Cada decisión relevante se documenta con **Problema, Alternativas, Decisión, Justificación
y Consecuencias** (sección 21 del documento maestro). Un ADR aceptado no se edita para
cambiar la decisión: se crea uno nuevo que lo sustituye y se actualiza el estado del
anterior.

| ADR                                                     | Decisión                                                              | Estado   |
| ------------------------------------------------------- | --------------------------------------------------------------------- | -------- |
| [0001](0001-monorepo-pnpm-node-24.md)                   | Monorepositorio con pnpm y Node.js 24 LTS                             | Aceptada |
| [0002](0002-django-5-2-lts.md)                          | Django 5.2 LTS como versión del backend                               | Aceptada |
| [0003](0003-typescript-6.md)                            | TypeScript 6.0 en todo el código TypeScript                           | Aceptada |
| [0004](0004-jwt-access-en-memoria-refresh-en-cookie.md) | JWT: access token en memoria y refresh token en cookie `httpOnly`     | Aceptada |
| [0005](0005-roles-en-tablas.md)                         | Roles de plataforma en tablas `roles` y `user_roles`                  | Aceptada |
| [0006](0006-contrato-openapi-cliente-generado.md)       | Contrato OpenAPI y cliente TypeScript generado                        | Aceptada |
| [0007](0007-i18n-tipado-minimo.md)                      | Internacionalización propia, mínima y tipada                          | Aceptada |
| [0008](0008-entorno-windows-docker-wsl2.md)             | Desarrollo en Windows 11 con Docker y WSL2 (modos completo e híbrido) | Aceptada |
| [0009](0009-formato-uniforme-de-errores.md)             | Formato uniforme de errores `{code, detail, errors?}`                 | Aceptada |
| [0010](0010-postgresql-17-redis-7.md)                   | PostgreSQL 17 y Redis 7 como base de desarrollo y CI                  | Aceptada |

## Plantilla

```markdown
# NNNN. Título en forma de decisión

- Estado: Propuesta | Aceptada | Sustituida por NNNN | Descartada
- Fecha: AAAA-MM-DD

## Problema

Qué hay que decidir y por qué ahora.

## Alternativas

1. Opción A: ventajas e inconvenientes.
2. Opción B: ventajas e inconvenientes.

## Decisión

Qué se hace, con el detalle suficiente para aplicarlo.

## Justificación

Por qué esta opción frente a las demás.

## Consecuencias

Qué cambia, qué riesgos se aceptan y qué habrá que revisar más adelante.
```
