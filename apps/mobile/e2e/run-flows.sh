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
LAST_OK=false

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

# Tras un fallo, el registro del trabajo recoge lo necesario para diagnosticarlo: los artefactos
# (capturas y jerarquías) no siempre se pueden descargar.
diagnose() {
  local name="$1"
  echo "::group::Diagnóstico de ${name}"
  if [ "$PLATFORM" = android ]; then
    echo "--- Textos e identificadores en pantalla"
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 &&
      adb shell cat /sdcard/ui.xml | tr '>' '\n' |
      grep -oE '(text|resource-id|content-desc)="[^"]+"' | head -n 80
    echo "--- Registro de la app (errores, JavaScript y WebView)"
    adb logcat -d -v time AndroidRuntime:E ReactNativeJS:V ReactNative:V chromium:W '*:S' |
      tail -n 120
  else
    echo "--- Jerarquía en pantalla"
    maestro hierarchy >"$OUT/jerarquia-${name}.json" 2>/dev/null
    grep -oE '"(text|accessibilityText|resource-id)" *: *"[^"]+"' "$OUT/jerarquia-${name}.json" |
      head -n 80
    # Tamaño del árbol: XCTest no captura árboles muy profundos y Maestro devuelve entonces solo
    # la app y la barra de estado.
    python3 -c 'import json, sys
def walk(node, depth):
    found = [walk(child, depth + 1) for child in node.get("children") or []]
    return max([depth] + [f[0] for f in found]), 1 + sum(f[1] for f in found)
try:
    tree = json.load(open(sys.argv[1]))
    print("Profundidad %d, elementos %d" % walk(tree, 0))
except Exception as error:
    print("Sin jerarquía legible:", error)' "$OUT/jerarquia-${name}.json"
    echo "--- Controlador de XCTest de Maestro (capturas del árbol)"
    xcrun simctl spawn booted log show --last 3m --style compact \
      --predicate 'process CONTAINS[c] "maestro"' 2>/dev/null |
      grep -iE 'snapshot|depth|illegal|hierarchy|error' | tail -n 40
    echo "--- Registro de la app"
    xcrun simctl spawn booted log show --last 3m --style compact \
      --predicate 'process == "ANATOMYLAB3D"' 2>/dev/null | tail -n 120
  fi
  echo "--- Últimas peticiones al backend"
  tail -n 30 "${RUNNER_TEMP:-/tmp}/anatomy-lab-e2e/backend.log" 2>/dev/null
  local log
  log=$(find "$OUT/depuracion/${name}" -name 'maestro.log' 2>/dev/null | head -n 1)
  if [ -n "$log" ]; then
    echo "--- Últimas órdenes de Maestro"
    grep -E 'Run|Tap|Assert|Wait|Scroll|Input|failed|Failed|COMPLETED|FAILED' "$log" | tail -n 40
  fi
  echo "::endgroup::"
}

# Android: cierra el aviso «… isn't responding» si el sistema lo muestra (pulsa «Wait» en sus
# coordenadas). Solo entre flujos: durante uno, Maestro usa UiAutomator.
dismiss_system_dialogs() {
  [ "$PLATFORM" = android ] || return 0
  local xml bounds
  adb shell uiautomator dump /sdcard/avisos.xml >/dev/null 2>&1 || return 0
  xml=$(adb shell cat /sdcard/avisos.xml)
  bounds=$(echo "$xml" | tr '>' '\n' | grep 'android:id/aerr_wait' |
    grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '[0-9]+' | tr '\n' ' ')
  if [ -n "$bounds" ]; then
    set -- $bounds
    adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
    echo "Aviso del sistema cerrado"
    sleep 2
  fi
}

flow() {
  local name="$1"
  dismiss_system_dialogs
  echo "::group::Flujo ${name}"
  if (cd "$OUT" && maestro test --format junit --output "$OUT/${name}.xml" \
    --debug-output "$OUT/depuracion/${name}" -e EMAIL="$EMAIL" "$HERE/flows/${name}.yaml"); then
    echo "| ${name} | correcto |" >>"$OUT/flujos.md"
    LAST_OK=true
    echo "::endgroup::"
  else
    echo "| ${name} | **falló** |" >>"$OUT/flujos.md"
    LAST_OK=false
    FAILED+=("$name")
    echo "::endgroup::"
    diagnose "$name"
  fi
}

# Memoria con el visor abierto. Android: PSS (dumpsys meminfo) del proceso de la app y del
# proceso aislado que dibuja la WebView. iOS: RSS en el anfitrión del proceso de la app y de
# los procesos de WebKit (contenido y GPU) del simulador.
memory() {
  local label="$1" app="" web=""
  # Solo con el visor abierto, es decir, si el flujo anterior terminó bien.
  if [ "$LAST_OK" != true ]; then
    echo "| ${label} | — | — | sin medida (el flujo falló) |" >>"$OUT/memoria.md"
    return 0
  fi
  if [ "$PLATFORM" = android ]; then
    adb shell dumpsys meminfo "$PKG" >"$OUT/meminfo-${label}-app.txt"
    app=$(awk '/TOTAL PSS:/ {print $3; exit}' "$OUT/meminfo-${label}-app.txt")
    # Procesos aislados de la WebView: suma de su PSS en la tabla «Total PSS by process».
    adb shell dumpsys meminfo >"$OUT/meminfo-${label}-todos.txt"
    web=$(awk '/Total PSS by process:/ {on = 1; next}
      on && NF == 0 {exit}
      on && /sandboxed_process/ {gsub(/[K:,]/, "", $1); sum += $1}
      END {print sum + 0}' "$OUT/meminfo-${label}-todos.txt")
    echo "| ${label} | ${app:-?} | ${web:-?} | PSS |" >>"$OUT/memoria.md"
    echo "Memoria (${label}): app ${app:-?} KB, WebView ${web:-?} KB (PSS)"
  else
    local pid content gpu
    pid=$(pgrep -f "/ANATOMYLAB3D.app/" | head -n 1)
    [ -n "$pid" ] || pid=$(pgrep -x ANATOMYLAB3D | head -n 1)
    ps -axo pid,rss,command | grep -E "ANATOMYLAB3D|WebKit\.(WebContent|GPU)" | grep -v grep |
      cut -c 1-160 | tail -n 8
    content=$(pgrep -n -f "com.apple.WebKit.WebContent")
    gpu=$(pgrep -n -f "com.apple.WebKit.GPU")
    ps -o pid,rss,command -p "${pid:-0}" -p "${content:-0}" -p "${gpu:-0}" >"$OUT/ps-${label}.txt" || true
    [ -n "$pid" ] && app=$(ps -o rss= -p "$pid" | tr -d ' ')
    web=0
    for p in $content $gpu; do web=$((web + $(ps -o rss= -p "$p" | tr -d ' '))); done
    echo "| ${label} | ${app:-?} | ${web} | RSS |" >>"$OUT/memoria.md"
    echo "Memoria (${label}): app ${app:-?} KB, WebKit ${web} KB (RSS)"
  fi
}

# Arranque de comprobación: abre la app, espera y deja en el registro qué muestra y sus errores
# (también si todo va bien), antes de los flujos.
smoke() {
  if [ "$PLATFORM" = android ]; then
    adb logcat -c
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
  else
    xcrun simctl launch booted "$PKG"
  fi
  sleep 20
  diagnose "arranque"
  if [ "$PLATFORM" = android ]; then
    echo "::group::Errores del sistema durante el arranque"
    adb logcat -d -v brief '*:E' | tail -n 80
    echo "::endgroup::"
    adb shell am force-stop "$PKG"
  else
    xcrun simctl terminate booted "$PKG" || true
  fi
}

if [ "$PLATFORM" = android ]; then
  # Ajuste de Android para pruebas: sin avisos de fallos ni de «no responde» del sistema.
  adb shell settings put global hide_error_dialogs 1 || true
  dismiss_system_dialogs
fi
install_app
if command -v maestro >/dev/null; then maestro --version; fi
smoke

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
