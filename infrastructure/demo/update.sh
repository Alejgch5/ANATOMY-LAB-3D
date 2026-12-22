#!/usr/bin/env bash
# Actualiza la demostración a la última versión de su rama (ADR 0055): primero la devuelve al
# estado limpio (para que la instantánea nueva no guarde lo que hayan cambiado los visitantes),
# trae el código y repite el instalador, que conserva los secretos, reconstruye las imágenes,
# migra, completa los datos y toma la instantánea nueva.
set -euo pipefail

DEMO_DIR="${DEMO_DIR:-/opt/anatomy-lab-3d}"
[ "$(id -u)" -eq 0 ] || {
  echo "Ejecuta la actualización como root (con sudo)." >&2
  exit 1
}
"$DEMO_DIR/infrastructure/demo/reset.sh"
git -C "$DEMO_DIR" pull --ff-only
exec "$DEMO_DIR/infrastructure/demo/install.sh"
