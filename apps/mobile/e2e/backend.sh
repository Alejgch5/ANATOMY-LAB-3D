#!/usr/bin/env bash
# Backend y servidor de modelos para las pruebas de la app en el emulador y el simulador (CI,
# ADR 0044). Usa PostgreSQL y Redis de la máquina y las variables de entorno del trabajo.
#
#   backend.sh prepare  migraciones, datos FICTICIOS y modelos reales de BodyParts3D 4.0
#   backend.sh start    API en :8000 y modelos (apps/web/dev-assets) en :5173, en segundo plano
#   backend.sh stop     los detiene (prueba «sin servidor»)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
STATE="${RUNNER_TEMP:-/tmp}/anatomy-lab-e2e"
PY="${PYTHON:-python}"
ACCOUNTS=(
  --editor editora.ficticia@example.com
  --verifier revisor.ficticio@example.com
  --approver sistemas.ficticio@example.com
)
mkdir -p "$STATE"

healthy() {
  curl -fsS -m 3 -o /dev/null http://127.0.0.1:8000/api/v1/health/ &&
    curl -fsS -m 3 -o /dev/null http://127.0.0.1:5173/dev-assets/ficticio/brazo/v1/modelo-low.glb
}

case "${1:-}" in
  prepare)
    cd "$ROOT/apps/backend"
    "$PY" manage.py migrate --noinput
    "$PY" manage.py seed_fictitious_content
    "$PY" manage.py import_bodyparts3d_skeleton "${ACCOUNTS[@]}"
    "$PY" manage.py import_bodyparts3d_body "${ACCOUNTS[@]}"
    ;;
  start)
    # $! debe ser el propio proceso de Python (no un subshell) para poder detenerlo después.
    cd "$ROOT/apps/backend"
    nohup "$PY" manage.py runserver 0.0.0.0:8000 --noreload >>"$STATE/backend.log" 2>&1 &
    echo $! >"$STATE/backend.pid"
    cd "$ROOT/apps/web"
    nohup "$PY" -m http.server 5173 --bind 0.0.0.0 >>"$STATE/assets.log" 2>&1 &
    echo $! >"$STATE/assets.pid"
    for _ in $(seq 1 60); do
      if healthy; then exit 0; fi
      sleep 2
    done
    echo "::error::El backend o el servidor de modelos no arrancó"
    tail -n 50 "$STATE/backend.log" "$STATE/assets.log"
    exit 1
    ;;
  stop)
    for name in backend assets; do
      if [ -f "$STATE/$name.pid" ]; then
        kill "$(cat "$STATE/$name.pid")" 2>/dev/null || true
        rm -f "$STATE/$name.pid"
      fi
    done
    pkill -f "manage.py runserver 0.0.0.0:8000" 2>/dev/null || true
    pkill -f "http.server 5173" 2>/dev/null || true
    for _ in $(seq 1 30); do
      if ! curl -fsS -m 2 -o /dev/null http://127.0.0.1:8000/api/v1/health/; then exit 0; fi
      sleep 1
    done
    echo "::error::El backend sigue respondiendo"
    exit 1
    ;;
  *)
    echo "Uso: $0 prepare|start|stop" >&2
    exit 2
    ;;
esac
