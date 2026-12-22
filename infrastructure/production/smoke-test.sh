#!/usr/bin/env bash
# Prueba de humo de un despliegue de producción (ADR 0052 y 0053): la web, sus cabeceras y su
# CSP, el proxy hacia la API, la salud por niveles, los estáticos de la administración y la
# redirección a HTTPS. Sirve en la CI y después de publicar una versión.
#
#   smoke-test.sh <url_base> <host>
#   p. ej.: smoke-test.sh http://localhost:8080 anatomylab.example.com
#           smoke-test.sh https://anatomylab.example.com anatomylab.example.com
#
# Por HTTP (detrás de la CDN), la cabecera X-Forwarded-Proto simula que la petición llegó por
# HTTPS. ADMIN_PATH: ruta de la administración (DJANGO_ADMIN_URL; por defecto admin/).
set -euo pipefail

base="${1:?Uso: smoke-test.sh <url_base> <host>}"
host="${2:?Uso: smoke-test.sh <url_base> <host>}"
https=(-H "Host: $host" -H "X-Forwarded-Proto: https")
failures=0

check() {
  local description="$1" ok="$2"
  if [ "$ok" = "1" ]; then
    echo "ok   $description"
  else
    echo "FALLA $description" >&2
    failures=$((failures + 1))
  fi
}

headers_of() { curl -fsS -o /dev/null -D - "$@" | tr -d '\r'; }
has() { grep -qi -- "$2" <<< "$1" && echo 1 || echo 0; }

# --- Web estática -----------------------------------------------------------------------------
check "/healthz responde" "$(grep -q ok <<< "$(curl -fsS "$base/healthz")" && echo 1 || echo 0)"
index="$(headers_of "${https[@]}" "$base/")"
check "la CSP llega con la web" "$(has "$index" "content-security-policy: default-src 'self'")"
check "la CSP admite WebAssembly" "$(has "$index" "script-src 'self' 'wasm-unsafe-eval'")"
check "la CSP prohíbe los marcos" "$(has "$index" "frame-ancestors 'none'")"
check "index.html sin caché" "$(has "$index" "cache-control: no-cache")"
check "nosniff en la web" "$(has "$index" "x-content-type-options: nosniff")"
entry="$(curl -fsS "${https[@]}" "$base/" | grep -o '/assets/index-[^"]*\.js' | head -1)"
check "la web enlaza su JavaScript con huella ($entry)" "$([ -n "$entry" ] && echo 1 || echo 0)"
if [ -n "$entry" ]; then
  asset="$(headers_of "${https[@]}" "$base$entry")"
  check "caché inmutable de /assets/" "$(has "$asset" "max-age=31536000, immutable")"
  check "los mapas de código no se sirven" \
    "$([ "$(curl -s -o /dev/null -w '%{http_code}' "$base$entry.map")" = "404" ] && echo 1 || echo 0)"
fi
spa="$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "${https[@]}" "$base/atlas/una-ruta")"
check "las rutas de la SPA vuelven a index.html" "$(has "$spa" "200 text/html")"

# --- API a través del proxy -------------------------------------------------------------------
health="$(curl -fsS -D - "${https[@]}" -H "X-Request-ID: humo-produccion-1" \
  "$base/api/v1/health/" | tr -d '\r')"
check "salud de la API (base de datos y Redis)" "$(has "$health" '"status":"ok"')"
check "el X-Request-ID llega de punta a punta" "$(has "$health" "x-request-id: humo-produccion-1")"
check "HSTS en la API" "$(has "$health" "strict-transport-security: max-age=")"
live="$(curl -fsS "${https[@]}" "$base/api/v1/health/live/")"
check "salud de vida" "$(has "$live" '"status":"ok"')"
admin_path="${ADMIN_PATH:-admin/}"
admin="$(curl -s -o /dev/null -w '%{http_code}' "${https[@]}" "$base/${admin_path}login/")"
check "la administración responde por el proxy" "$([ "$admin" = "200" ] && echo 1 || echo 0)"
static="$(headers_of "${https[@]}" "$base/static/admin/css/base.css")"
check "WhiteNoise sirve los estáticos de la administración" "$(has "$static" "content-type: text/css")"
if [[ "$base" == https://* ]]; then
  # Detrás de un proxy con TLS propio (Caddy en la demostración): él redirige el puerto 80.
  redirect="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "http://$host/api/v1/users/me/")"
  check "HTTP se redirige a HTTPS" \
    "$(grep -qE "^30[18] https://$host/" <<< "$redirect" && echo 1 || echo 0)"
else
  redirect="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H "Host: $host" \
    "$base/api/v1/users/me/")"
  check "HTTP se redirige a HTTPS" "$(has "$redirect" "301 https://$host/")"
fi

if [ "$failures" -gt 0 ]; then
  echo "$failures comprobaciones fallidas." >&2
  exit 1
fi
echo "Producción: todas las comprobaciones correctas."
