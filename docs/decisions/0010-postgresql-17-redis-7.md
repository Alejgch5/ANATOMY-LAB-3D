# 0010. PostgreSQL 17 y Redis 7 como base de desarrollo y CI

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El documento maestro fija PostgreSQL y Redis, no sus versiones. Hay que elegirlas para
desarrollo y CI sin comprometer todavía el proveedor de producción.

## Alternativas

1. **PostgreSQL 18:** la más reciente.
2. **PostgreSQL 17:** madura y con soporte comunitario hasta noviembre de 2029 (cinco años
   desde su publicación, según la política del proyecto).
3. **Redis 7.4 (imagen `redis:7`):** licencias RSALv2/SSPLv1, que permiten el uso interno.
4. **Redis 8:** añade la opción AGPLv3.
5. **Valkey** (bifurcación con licencia BSD): compatible con el protocolo de Redis.

## Decisión

- `postgres:17-alpine` y `redis:7-alpine` (hoy 17.12 y 7.4.12) en Docker Compose y en la CI.
- Las versiones de producción se fijarán con el proveedor en la Fase 10: PostgreSQL 17 o
  superior, y Redis administrado o Valkey.

## Justificación

PostgreSQL 17 es una base conservadora con amplia oferta administrada. Incluye las
extensiones previstas (`pg_trgm`, `unaccent`) y Django 5.2 lo admite. El proyecto solo usa
funciones básicas de Redis (caché, límites de peticiones y cola de Celery), compatibles con
Redis 7 y 8 y con Valkey, así que la elección no ata el código.

## Consecuencias

- Subir a PostgreSQL 18 es un cambio de imagen más una migración de datos (`pg_upgrade` o
  volcado y restauración) que se planificará con la producción.
- Antes de producción, revisión legal de la licencia de Redis 7.4 o adopción de Valkey o un
  servicio administrado ([LICENSING](../LICENSING.md#dependencias-de-software)).
