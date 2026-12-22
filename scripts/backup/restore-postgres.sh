#!/usr/bin/env bash
# Restaura una copia cifrada en una base de datos VACÍA (ADR 0054). Nunca restaura encima de
# una base de datos con tablas: así no puede sobrescribir producción por error.
#
#   restore-postgres.sh <copia.dump.age>
#
# Variables:
#   BACKUP_AGE_IDENTITY  archivo con la clave privada de age. Obligatoria.
#   RESTORE_DB           base de datos destino, ya creada y vacía. Obligatoria.
#   POSTGRES_USER        obligatoria; POSTGRES_HOST, POSTGRES_PORT, POSTGRES_PASSWORD.
#   PG_RESTORE, PSQL     órdenes de pg_restore y psql (por defecto las del sistema; p. ej.,
#                        «docker compose exec -T db pg_restore»).
set -euo pipefail

file="${1:?Uso: restore-postgres.sh <copia.dump.age>}"
: "${BACKUP_AGE_IDENTITY:?Falta BACKUP_AGE_IDENTITY (archivo con la clave privada de age).}"
: "${RESTORE_DB:?Falta RESTORE_DB (base de datos destino vacía).}"
: "${POSTGRES_USER:?Falta POSTGRES_USER.}"
read -r -a pg_restore <<< "${PG_RESTORE:-pg_restore}"
read -r -a psql <<< "${PSQL:-psql}"

connection=(-U "$POSTGRES_USER")
if [ -n "${POSTGRES_HOST:-}" ]; then connection+=(-h "$POSTGRES_HOST"); fi
if [ -n "${POSTGRES_PORT:-}" ]; then connection+=(-p "$POSTGRES_PORT"); fi
export PGPASSWORD="${POSTGRES_PASSWORD:-}"

if [ -f "$file.sha256" ]; then
  (cd "$(dirname "$file")" && sha256sum --check --quiet "$(basename "$file").sha256")
fi

tables="$("${psql[@]}" "${connection[@]}" -d "$RESTORE_DB" -tAc \
  "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")"
if [ "$tables" != "0" ]; then
  echo "La base de datos «$RESTORE_DB» tiene $tables tablas: no se restaura encima." >&2
  exit 1
fi

age --decrypt --identity "$BACKUP_AGE_IDENTITY" "$file" \
  | "${pg_restore[@]}" --no-owner --no-privileges --exit-on-error \
    "${connection[@]}" -d "$RESTORE_DB"
echo "Copia restaurada en «$RESTORE_DB»."
