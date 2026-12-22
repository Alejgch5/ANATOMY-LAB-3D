#!/usr/bin/env bash
# Compara el número exacto de filas de cada tabla de dos bases de datos (ADR 0054): comprueba
# que una restauración trae todo. Termina con error si alguna tabla difiere.
#
#   compare-databases.sh <base_origen> <base_restaurada>
#
# Variables: POSTGRES_USER (obligatoria), POSTGRES_HOST, POSTGRES_PORT, POSTGRES_PASSWORD y
# PSQL (orden de psql, como en restore-postgres.sh).
set -euo pipefail

source_db="${1:?Uso: compare-databases.sh <base_origen> <base_restaurada>}"
restored_db="${2:?Uso: compare-databases.sh <base_origen> <base_restaurada>}"
: "${POSTGRES_USER:?Falta POSTGRES_USER.}"
read -r -a psql <<< "${PSQL:-psql}"

connection=(-U "$POSTGRES_USER")
if [ -n "${POSTGRES_HOST:-}" ]; then connection+=(-h "$POSTGRES_HOST"); fi
if [ -n "${POSTGRES_PORT:-}" ]; then connection+=(-p "$POSTGRES_PORT"); fi
export PGPASSWORD="${POSTGRES_PASSWORD:-}"

# Recuento exacto (no las estadísticas) de cada tabla del esquema public.
counts_sql="
DO \$\$
DECLARE t text; n bigint;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    RAISE NOTICE '% %', t, n;
  END LOOP;
END \$\$;"

count_rows() {
  "${psql[@]}" "${connection[@]}" -d "$1" -qtA -v ON_ERROR_STOP=1 -c "$counts_sql" 2>&1 \
    | sed -n 's/^NOTICE: *//p'
}

source_counts="$(count_rows "$source_db")"
restored_counts="$(count_rows "$restored_db")"
if [ -z "$source_counts" ]; then
  echo "No se pudieron contar las tablas de «$source_db»." >&2
  exit 1
fi
if ! diff <(echo "$source_counts") <(echo "$restored_counts"); then
  echo "Las bases de datos difieren (arriba, las tablas distintas)." >&2
  exit 1
fi
echo "Iguales: $(echo "$source_counts" | wc -l) tablas con los mismos recuentos."
