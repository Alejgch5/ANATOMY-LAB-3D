#!/usr/bin/env bash
# Comprueba que este equipo (Linux, macOS o WSL) tiene lo necesario para desarrollar
# ANATOMY LAB 3D. Solo lee información: no instala ni modifica nada.
# En Windows usa scripts/verify-environment.ps1. Guía: docs/setup/LOCAL_DEVELOPMENT.md
#
#   bash scripts/verify-environment.sh
set -uo pipefail

MIN_NODE="22.22.0"
RECOMMENDED_NODE_MAJOR="24"
MIN_PNPM="10.28.0"
MIN_PYTHON="3.13.0"
MIN_GIT="2.40.0"
PORTS="5432:PostgreSQL 6379:Redis 8000:API-Django 5173:Web-Vite"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT" || exit 2

ERRORS=0
WARNINGS=0
if [ -t 1 ]; then
  GREEN=$'\033[32m' YELLOW=$'\033[33m' RED=$'\033[31m' GREY=$'\033[90m' RESET=$'\033[0m'
else
  GREEN='' YELLOW='' RED='' GREY='' RESET=''
fi

result() { # result ESTADO NOMBRE DETALLE [SUGERENCIA]
  local status="$1" name="$2" detail="$3" hint="${4:-}" color="$GREEN"
  case "$status" in
    AVISO) color="$YELLOW"; WARNINGS=$((WARNINGS + 1)) ;;
    ERROR) color="$RED"; ERRORS=$((ERRORS + 1)) ;;
  esac
  printf '%s[%-5s] %s: %s%s\n' "$color" "$status" "$name" "$detail" "$RESET"
  if [ -n "$hint" ] && [ "$status" != "OK" ]; then
    printf '%s        -> %s%s\n' "$GREY" "$hint" "$RESET"
  fi
}

# Primera versión X.Y[.Z] que aparezca en el texto.
extract_version() { grep -Eo '[0-9]+\.[0-9]+(\.[0-9]+)?' | head -n 1; }

# version_ge A B: verdadero si A >= B (sin depender de "sort -V").
version_ge() {
  awk -v a="$1" -v b="$2" 'BEGIN {
    n = split(a, x, "."); m = split(b, y, ".")
    for (i = 1; i <= 3; i++) {
      xi = (i <= n) ? x[i] + 0 : 0; yi = (i <= m) ? y[i] + 0 : 0
      if (xi > yi) exit 0
      if (xi < yi) exit 1
    }
    exit 0
  }'
}

tool_version() { # tool_version COMANDO [ARGS...] -> versión o vacío
  command -v "$1" >/dev/null 2>&1 || return 0
  "$@" 2>/dev/null | extract_version
}

check_min() { # check_min NOMBRE VERSIÓN MÍNIMA SUGERENCIA
  local name="$1" version="$2" minimum="$3" hint="$4"
  if [ -z "$version" ]; then
    result ERROR "$name" "No encontrado" "$hint"
  elif ! version_ge "$version" "$minimum"; then
    result ERROR "$name" "$version (mínimo $minimum)" "$hint"
  else
    result OK "$name" "$version"
  fi
}

echo
echo "ANATOMY LAB 3D: verificación del entorno de desarrollo ($(uname -s))"
echo "Repositorio: $REPO_ROOT"
echo

# --- Sistema -------------------------------------------------------------------------------
if grep -qi microsoft /proc/version 2>/dev/null; then
  result OK "Sistema" "WSL ($(uname -r))"
  case "$REPO_ROOT" in
    /mnt/*) result AVISO "Ubicación" "El repositorio está en el disco de Windows ($REPO_ROOT)" \
      "En WSL, clona dentro de ~/ (sistema de archivos Linux): mucho más rápido y con recarga en caliente." ;;
  esac
else
  result OK "Sistema" "$(uname -s) $(uname -r)"
fi

free_gb="$(df -Pk "$REPO_ROOT" | awk 'NR == 2 { printf "%d", $4 / 1048576 }')"
if [ -n "$free_gb" ] && [ "$free_gb" -ge 20 ]; then
  result OK "Espacio en disco" "${free_gb} GB libres"
else
  result AVISO "Espacio en disco" "${free_gb:-?} GB libres" "Se recomiendan al menos 20 GB."
fi

# --- Herramientas --------------------------------------------------------------------------
check_min "Git" "$(tool_version git --version)" "$MIN_GIT" "Instala Git 2.40 o superior."
if [ -f apps/backend/manage.py ] && grep -q $'\r' apps/backend/manage.py; then
  result AVISO "Finales de línea" "Hay archivos con CRLF en la copia de trabajo" "git add --renormalize ."
else
  result OK "Finales de línea" "LF, según .gitattributes"
fi

node_version="$(tool_version node --version)"
check_min "Node.js" "$node_version" "$MIN_NODE" "Instala Node $RECOMMENDED_NODE_MAJOR LTS (ver .nvmrc), por ejemplo con nvm o fnm."
if [ -n "$node_version" ] && [ "${node_version%%.*}" != "$RECOMMENDED_NODE_MAJOR" ] && version_ge "$node_version" "$MIN_NODE"; then
  result AVISO "Node.js" "Se recomienda Node $RECOMMENDED_NODE_MAJOR LTS (ver .nvmrc)"
fi

# Corepack instala la versión de pnpm fijada en package.json sin preguntar.
check_min "pnpm" "$(COREPACK_ENABLE_DOWNLOAD_PROMPT=0 tool_version pnpm --version)" "$MIN_PNPM" "corepack enable"

python_version="$(tool_version python3.13 --version)"
[ -n "$python_version" ] || python_version="$(tool_version python3 --version)"
check_min "Python" "$python_version" "$MIN_PYTHON" "Instala Python 3.13 (por ejemplo: uv python install 3.13)."

uv_version="$(tool_version uv --version)"
if [ -n "$uv_version" ]; then
  result OK "uv (opcional)" "$uv_version"
else
  result AVISO "uv (opcional)" "No encontrado" "Solo hace falta para regenerar requirements/*.txt: https://docs.astral.sh/uv/"
fi

# --- Docker --------------------------------------------------------------------------------
docker_version="$(tool_version docker --version)"
if [ -z "$docker_version" ]; then
  result ERROR "Docker" "No encontrado" "Instala Docker Engine o Docker Desktop."
else
  result OK "Docker" "$docker_version"
  compose_version="$(tool_version docker compose version --short)"
  if [ -n "$compose_version" ]; then
    result OK "Docker Compose" "$compose_version"
  else
    result ERROR "Docker Compose" "No disponible" "Instala el plugin Compose v2 (docker compose)."
  fi
  if docker info >/dev/null 2>&1; then
    result OK "Motor de Docker" "En marcha"
  else
    result ERROR "Motor de Docker" "No responde" "Arranca Docker (Docker Desktop o: sudo systemctl start docker)."
  fi
fi

# --- Puertos del stack ---------------------------------------------------------------------
for entry in $PORTS; do
  port="${entry%%:*}" service="${entry#*:}"
  in_use=""
  if command -v ss >/dev/null 2>&1; then
    grep -q . <<< "$(ss -ltnH "sport = :$port" 2>/dev/null)" && in_use="sí"
  elif command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 && in_use="sí"
  fi
  if [ -n "$in_use" ]; then
    result AVISO "Puerto $port" "En uso ($service)" \
      "Si es el propio stack de Docker, es normal. Si no, cambia el puerto en .env (ver .env.example)."
  else
    result OK "Puerto $port" "Libre ($service)"
  fi
done

# --- Configuración -------------------------------------------------------------------------
if [ -f .env ]; then
  result OK "Archivo .env" "Presente (no se sube al repositorio)"
else
  result OK "Archivo .env" "No existe: se usan los valores de desarrollo por defecto (opcional: cp .env.example .env)"
fi

echo
if [ "$ERRORS" -gt 0 ]; then
  printf '%sResultado: %d error(es) y %d aviso(s). Corrige los errores antes de continuar.%s\n' "$RED" "$ERRORS" "$WARNINGS" "$RESET"
  exit 1
fi
printf '%sResultado: entorno listo (%d aviso(s)).%s\n' "$GREEN" "$WARNINGS" "$RESET"
