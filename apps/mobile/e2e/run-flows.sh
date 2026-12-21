#!/usr/bin/env bash
# Pruebas de la app en el emulador de Android o en el simulador de iOS (CI, ADR 0044):
# instala la app, ejecuta los flujos táctiles de Maestro, mide la memoria con el visor 3D
# abierto, detiene el servidor para la parte sin conexión y lo vuelve a arrancar para la
# sincronización. Sigue aunque un flujo falle y termina con error si alguno falló.
#
#   run-flows.sh android|ios <.apk o .app> <carpeta de resultados>
set -uo pipefail

PLATFORM="$1"
APP="$2"
mkdir -p "$3"
OUT="$(cd "$3" && pwd)"
HERE="$(cd "$(dirname "$0")" && pwd)"
PKG=com.anatomylab3d.app
# Cuenta FICTICIA nueva en cada ejecución (dominio reservado example.com).
EMAIL="movil.$(date +%s).$RANDOM@example.com"
FAILED=()

{
  echo "## App móvil en ${PLATFORM}"
  echo
  echo "| Flujo | Resultado |"
  echo "|---|---|"
} >"$OUT/flujos.md"
{
  echo
  echo "| Momento | App (KB) | Motor web (KB) | Medida |"
  echo "|---|---|---|---|"
} >"$OUT/memoria.md"

install_app() {
  if [ "$PLATFORM" = android ]; then
    adb install -r "$APP"
  else
    xcrun simctl install booted "$APP"
  fi
}

flow() {
  local name="$1"
  echo "::group::Flujo ${name}"
  if (cd "$OUT" && maestro test --format junit --output "$OUT/${name}.xml" \
    --debug-output "$OUT/depuracion/${name}" -e EMAIL="$EMAIL" "$HERE/flows/${name}.yaml"); then
    echo "| ${name} | correcto |" >>"$OUT/flujos.md"
  else
    echo "| ${name} | **falló** |" >>"$OUT/flujos.md"
    FAILED+=("$name")
  fi
  echo "::endgroup::"
}

# Memoria con el visor abierto. Android: PSS (dumpsys meminfo) del proceso de la app y del
# proceso aislado que dibuja la WebView. iOS: RSS en el anfitrión del proceso de la app y de
# los procesos de WebKit (contenido y GPU) del simulador.
memory() {
  local label="$1" app="" web=""
  if [ "$PLATFORM" = android ]; then
    adb shell dumpsys meminfo "$PKG" >"$OUT/meminfo-${label}-app.txt"
    app=$(awk '/TOTAL PSS:/ {print $3; exit}' "$OUT/meminfo-${label}-app.txt")
    local pid
    pid=$(adb shell ps -A | awk '/sandboxed_process/ {print $2; exit}')
    if [ -n "$pid" ]; then
      adb shell dumpsys meminfo "$pid" >"$OUT/meminfo-${label}-webview.txt"
      web=$(awk '/TOTAL PSS:/ {print $3; exit}' "$OUT/meminfo-${label}-webview.txt")
    fi
    echo "| ${label} | ${app:-?} | ${web:-?} | PSS |" >>"$OUT/memoria.md"
  else
    local pid content gpu
    pid=$(pgrep -f "ANATOMYLAB3D.app/ANATOMYLAB3D" | head -n 1)
    content=$(pgrep -n -f "com.apple.WebKit.WebContent")
    gpu=$(pgrep -n -f "com.apple.WebKit.GPU")
    ps -o pid,rss,command -p "${pid:-0}" -p "${content:-0}" -p "${gpu:-0}" >"$OUT/ps-${label}.txt" || true
    [ -n "$pid" ] && app=$(ps -o rss= -p "$pid" | tr -d ' ')
    web=0
    for p in $content $gpu; do web=$((web + $(ps -o rss= -p "$p" | tr -d ' '))); done
    echo "| ${label} | ${app:-?} | ${web} | RSS |" >>"$OUT/memoria.md"
  fi
}

install_app
if command -v maestro >/dev/null; then maestro --version; fi

flow 01-arranque-y-pestanas
flow 02-atlas-y-ficha
flow 03-visor-tactil
memory "visor con el modelo ficticio"
flow 03b-visor-cuerpo
memory "visor con el cuerpo humano (BodyParts3D, bajo)"
flow 04-registro-y-aprendizaje
flow 05-descargas

"$HERE/backend.sh" stop
flow 06-sin-servidor
"$HERE/backend.sh" start
flow 07-reconexion

cat "$OUT/flujos.md" "$OUT/memoria.md" >"$OUT/resumen.md"
if [ "${#FAILED[@]}" -gt 0 ]; then
  echo "::error::Flujos con fallos: ${FAILED[*]}"
  exit 1
fi
