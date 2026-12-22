#!/usr/bin/env bash
# Devuelve la demostración al estado de la instalación (ADR 0055); lo programa el instalador
# cada noche. Restaura la instantánea de la base de datos, vacía Redis (sesiones, cachés y colas)
# y aplica las migraciones pendientes.
set -euo pipefail

DEMO_DIR="${DEMO_DIR:-/opt/anatomy-lab-3d}"
STATE_DIR="${DEMO_STATE_DIR:-/var/lib/anatomy-lab-3d-demo}"
snapshot="$STATE_DIR/instantanea.dump"
value() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2-; }

[ -f "$snapshot" ] || {
  echo "No existe $snapshot: ejecuta antes install.sh." >&2
  exit 1
}
cd "$DEMO_DIR/infrastructure/production"
user="$(value POSTGRES_USER)"
database="$(value POSTGRES_DB)"

docker compose stop web backend worker beat
docker compose exec -T db dropdb -U "$user" --if-exists --force "$database"
docker compose exec -T db createdb -U "$user" "$database"
docker compose exec -T db pg_restore -U "$user" -d "$database" --no-owner --exit-on-error \
  < "$snapshot"
docker compose exec -T redis redis-cli FLUSHALL > /dev/null
docker compose --profile autonomo --profile release run --rm migrate
docker compose up -d --wait
echo "Demostración restablecida ($(date -u +%Y-%m-%dT%H:%M:%SZ))."
