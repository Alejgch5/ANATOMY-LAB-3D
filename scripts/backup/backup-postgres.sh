#!/usr/bin/env bash
# Copia de seguridad cifrada de PostgreSQL (ADR 0054).
#
# Hace un pg_dump en formato personalizado (comprimido), lo cifra con age para una clave
# PÚBLICA (el servidor cifra pero no puede descifrar) y, si se configura, lo sube a un
# almacenamiento S3 compatible de otra cuenta.
#
# Variables:
#   BACKUP_AGE_RECIPIENT  clave pública de age (age1...). Obligatoria.
#   POSTGRES_DB, POSTGRES_USER  obligatorias; POSTGRES_HOST, POSTGRES_PORT, POSTGRES_PASSWORD.
#   BACKUP_DIR            carpeta de las copias (por defecto ./backups).
#   BACKUP_S3_URI         opcional: s3://cubo/ruta/ (necesita la CLI de AWS y sus credenciales).
#   BACKUP_S3_ENDPOINT    opcional: endpoint S3 compatible (p. ej., Cloudflare R2).
#   PG_DUMP               orden de pg_dump (por defecto «pg_dump»; p. ej., «docker compose exec
#                         -T db pg_dump» para usar el del contenedor, de la misma versión).
#
# Escribe en la salida estándar la ruta de la copia (y su .sha256 al lado).
set -euo pipefail

: "${BACKUP_AGE_RECIPIENT:?Falta BACKUP_AGE_RECIPIENT (clave pública de age).}"
: "${POSTGRES_DB:?Falta POSTGRES_DB.}"
: "${POSTGRES_USER:?Falta POSTGRES_USER.}"
read -r -a pg_dump <<< "${PG_DUMP:-pg_dump}"

backup_dir="${BACKUP_DIR:-./backups}"
mkdir -p "$backup_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$backup_dir/anatomy-lab-${POSTGRES_DB}-${stamp}.dump.age"

connection=(-U "$POSTGRES_USER")
if [ -n "${POSTGRES_HOST:-}" ]; then connection+=(-h "$POSTGRES_HOST"); fi
if [ -n "${POSTGRES_PORT:-}" ]; then connection+=(-p "$POSTGRES_PORT"); fi
export PGPASSWORD="${POSTGRES_PASSWORD:-}"

# Sin dueños ni permisos: se puede restaurar con otro usuario. pipefail: si pg_dump falla, la
# copia se descarta (no queda un archivo cifrado a medias).
"${pg_dump[@]}" --format=custom --compress=6 --no-owner --no-privileges \
  "${connection[@]}" "$POSTGRES_DB" \
  | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$file.partial"
mv "$file.partial" "$file"
(cd "$backup_dir" && sha256sum "$(basename "$file")" > "$(basename "$file").sha256")

if [ -n "${BACKUP_S3_URI:-}" ]; then
  endpoint=()
  if [ -n "${BACKUP_S3_ENDPOINT:-}" ]; then endpoint=(--endpoint-url "$BACKUP_S3_ENDPOINT"); fi
  aws "${endpoint[@]}" s3 cp "$file" "$BACKUP_S3_URI" --only-show-errors
  aws "${endpoint[@]}" s3 cp "$file.sha256" "$BACKUP_S3_URI" --only-show-errors
fi

echo "$file"
