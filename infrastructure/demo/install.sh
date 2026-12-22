#!/usr/bin/env bash
# Demostración pública de ANATOMY LAB 3D en un servidor Ubuntu, con un solo comando (ADR 0055):
#
#   curl -fsSL https://raw.githubusercontent.com/Alejgch5/ANATOMY-LAB-3D/main/infrastructure/demo/install.sh | sudo bash
#
# Instala Docker si falta, descarga el código, genera los secretos EN ESTE SERVIDOR (nunca salen
# de él), construye las imágenes de producción, arranca todo detrás de Caddy (HTTPS automático),
# carga la anatomía real y los ejemplos FICTICIOS, crea las cuentas de demostración, toma la
# instantánea del reinicio nocturno y comprueba el resultado. Se puede repetir: conserva los
# secretos y los datos (update.sh lo usa para actualizar).
#
# Variables opcionales:
#   DEMO_DOMAIN      dominio (por defecto, <ip-con-guiones>.sslip.io con la IP pública)
#   DEMO_DIR         carpeta del código (/opt/anatomy-lab-3d; si ya es un repositorio, se usa)
#   DEMO_REPO, DEMO_BRANCH   origen del código (este repositorio, rama main)
#   DEMO_STATE_DIR   instantánea y credenciales (/var/lib/anatomy-lab-3d-demo)
#   DEMO_SKIP_DOCKER_INSTALL=1, DEMO_SKIP_BUILD=1, DEMO_SKIP_TIMERS=1   para pruebas
set -euo pipefail

# Todo va dentro de main(), que se llama en la última línea: con «curl … | sudo bash», bash lee
# el script entero antes de ejecutar nada, y ninguna orden que lea la entrada estándar (docker
# compose exec, apt-get...) puede comerse el resto del script.
main() {
export DEBIAN_FRONTEND=noninteractive

DEMO_DIR="${DEMO_DIR:-/opt/anatomy-lab-3d}"
DEMO_REPO="${DEMO_REPO:-https://github.com/Alejgch5/ANATOMY-LAB-3D.git}"
DEMO_BRANCH="${DEMO_BRANCH:-main}"
STATE_DIR="${DEMO_STATE_DIR:-/var/lib/anatomy-lab-3d-demo}"

log() { printf '\n==> %s\n' "$*"; }
fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}
random() { openssl rand -hex "$1"; }
value() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2-; }

[ "$(id -u)" -eq 0 ] || fail "Ejecuta el instalador como root (con sudo)."

# --- 1. Docker y herramientas -----------------------------------------------------------------
if ! command -v docker > /dev/null 2>&1; then
  [ "${DEMO_SKIP_DOCKER_INSTALL:-0}" = 1 ] && fail "Falta Docker."
  log "Instalando Docker (script oficial de get.docker.com)"
  curl -fsSL https://get.docker.com | sh
fi
docker compose version > /dev/null 2>&1 || fail "Falta el plugin «docker compose»."
for tool in git openssl curl; do
  if ! command -v "$tool" > /dev/null 2>&1; then
    apt-get update -qq && apt-get install -y -qq "$tool"
  fi
done

# --- 2. Código --------------------------------------------------------------------------------
if [ -d "$DEMO_DIR/.git" ]; then
  log "Código en $DEMO_DIR (para traer otra versión: infrastructure/demo/update.sh)"
else
  log "Descargando el código en $DEMO_DIR"
  git clone --depth 1 --branch "$DEMO_BRANCH" "$DEMO_REPO" "$DEMO_DIR"
fi
cd "$DEMO_DIR/infrastructure/production"

# --- 3. Dominio y secretos (solo la primera vez; después se conservan) -------------------------
if [ ! -f .env ]; then
  if [ -z "${DEMO_DOMAIN:-}" ]; then
    ip="$(curl -fsS4 --max-time 10 https://api.ipify.org || curl -fsS4 --max-time 10 https://ifconfig.me || true)"
    [[ "$ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
      fail "No se pudo averiguar la IP pública del servidor: define DEMO_DOMAIN."
    DEMO_DOMAIN="${ip//./-}.sslip.io"
  fi
  log "Generando los secretos en este servidor (.env, solo legible por root)"
  umask 077
  sed -e "s|^BACKEND_IMAGE=.*|BACKEND_IMAGE=anatomy-lab-3d/backend:demo|" \
    -e "s|^WEB_IMAGE=.*|WEB_IMAGE=anatomy-lab-3d/web:demo|" \
    -e "s|^WEB_PORT=.*|WEB_PORT=127.0.0.1:8080|" \
    -e "s|^ASSETS_ORIGIN=.*|ASSETS_ORIGIN=|" \
    -e "s|^DJANGO_SECRET_KEY=.*|DJANGO_SECRET_KEY=$(random 40)|" \
    -e "s|^DJANGO_ALLOWED_HOSTS=.*|DJANGO_ALLOWED_HOSTS=$DEMO_DOMAIN|" \
    -e "s|^CSRF_TRUSTED_ORIGINS=.*|CSRF_TRUSTED_ORIGINS=https://$DEMO_DOMAIN|" \
    -e "s|^WEB_APP_URL=.*|WEB_APP_URL=https://$DEMO_DOMAIN|" \
    -e "s|^DJANGO_NUM_PROXIES=.*|DJANGO_NUM_PROXIES=2|" \
    -e "s|^# DJANGO_ADMIN_URL=.*|DJANGO_ADMIN_URL=admin/gestion-$(random 6)/|" \
    -e "s|^ANATOMY_ASSETS_BASE_URL=.*|ANATOMY_ASSETS_BASE_URL=https://$DEMO_DOMAIN/modelos|" \
    -e "s|^POSTGRES_HOST=.*|POSTGRES_HOST=db|" \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(random 24)|" \
    -e "s|^DEFAULT_FROM_EMAIL=.*|DEFAULT_FROM_EMAIL=ANATOMY LAB 3D <no-reply@example.com>|" \
    -e "s|^SENTRY_ENVIRONMENT=.*|SENTRY_ENVIRONMENT=demo|" \
    .env.example > .env
  cat >> .env << ENV

# --- Demostración pública (ADR 0055), generado por infrastructure/demo/install.sh -------------
COMPOSE_FILE=compose.yml:../demo/compose.demo.yml
COMPOSE_PROFILES=autonomo
DEMO_DOMAIN=$DEMO_DOMAIN
# DJANGO_NUM_PROXIES=2 (arriba): Caddy y el Nginx de la web. HSTS corto: es una demostración.
DJANGO_SECURE_HSTS_SECONDS=86400
BILLING_SIMULATED_WEBHOOK_SECRET=$(random 32)
DEMO_PASSWORD=Anatomia-$(random 4)
DEMO_OWNER_EMAIL=responsable.demo@example.com
DEMO_OWNER_PASSWORD=$(random 12)
ENV
fi
DEMO_DOMAIN="$(value DEMO_DOMAIN)"

# --- 4. Imágenes ---------------------------------------------------------------------------
if [ "${DEMO_SKIP_BUILD:-0}" != 1 ]; then
  log "Construyendo las imágenes de producción (unos minutos)"
  docker build --target production -f "$DEMO_DIR/infrastructure/docker/backend/Dockerfile" \
    -t anatomy-lab-3d/backend:demo "$DEMO_DIR/apps/backend"
  docker build --target production -f "$DEMO_DIR/infrastructure/docker/web/Dockerfile" \
    -t anatomy-lab-3d/web:demo "$DEMO_DIR"
fi

# --- 5. Base de datos, migraciones y servicios ----------------------------------------------------
log "Migraciones"
docker compose up -d --wait db redis
docker compose --profile autonomo --profile release run --rm migrate
log "Arrancando la demostración"
docker compose up -d --wait

# --- 6. Datos (idempotente) -----------------------------------------------------------------------
log "Cargando la anatomía real y los ejemplos FICTICIOS (varios minutos la primera vez)"
docker compose exec -T backend python manage.py setup_demo

# --- 7. Instantánea del reinicio nocturno ----------------------------------------------------
log "Instantánea para el reinicio nocturno"
mkdir -p "$STATE_DIR"
chmod 700 "$STATE_DIR"
docker compose exec -T db pg_dump -Fc -U "$(value POSTGRES_USER)" "$(value POSTGRES_DB)" \
  > "$STATE_DIR/instantanea.dump.partial"
mv "$STATE_DIR/instantanea.dump.partial" "$STATE_DIR/instantanea.dump"

if [ "${DEMO_SKIP_TIMERS:-0}" != 1 ]; then
  cat > /etc/systemd/system/anatomy-lab-3d-demo-reset.service << UNIT
[Unit]
Description=Reinicio nocturno de la demostración de ANATOMY LAB 3D
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
Environment=DEMO_DIR=$DEMO_DIR
Environment=DEMO_STATE_DIR=$STATE_DIR
ExecStart=$DEMO_DIR/infrastructure/demo/reset.sh
UNIT
  cat > /etc/systemd/system/anatomy-lab-3d-demo-reset.timer << UNIT
[Unit]
Description=Reinicio nocturno de la demostración de ANATOMY LAB 3D

[Timer]
OnCalendar=*-*-* 04:00:00
Persistent=true

[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
  systemctl enable --now anatomy-lab-3d-demo-reset.timer > /dev/null
fi

# --- 8. Comprobación ------------------------------------------------------------------------------
if [ "$DEMO_DOMAIN" = localhost ]; then
  # Pruebas sin dominio público: Caddy firma con su CA local, que crea al arrancar.
  for attempt in $(seq 1 30); do
    docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt "$STATE_DIR/ca-local.crt" \
      > /dev/null 2>&1 && break
    [ "$attempt" = 30 ] && fail "Caddy no ha creado su CA local."
    sleep 2
  done
  export CURL_CA_BUNDLE="$STATE_DIR/ca-local.crt"
fi
log "Comprobando https://$DEMO_DOMAIN (el primer certificado puede tardar un minuto)"
for attempt in $(seq 1 60); do
  curl -fsS -o /dev/null "https://$DEMO_DOMAIN/healthz" 2> /dev/null && break
  [ "$attempt" = 60 ] && fail "https://$DEMO_DOMAIN no responde: ¿están abiertos los puertos 80 y 443?"
  sleep 5
done
ADMIN_PATH="$(value DJANGO_ADMIN_URL)" "$DEMO_DIR/infrastructure/production/smoke-test.sh" \
  "https://$DEMO_DOMAIN" "$DEMO_DOMAIN"

summary="$(
  cat << SUMMARY
================================================================================
ANATOMY LAB 3D: demostración lista en https://$DEMO_DOMAIN

Cuentas de demostración (contraseña: $(value DEMO_PASSWORD)):
  estudiante.universidad@example.com
  docente.universidad@example.com
  admin.universidad@example.com
El atlas y el visor 3D se ven sin cuenta. Los datos vuelven cada noche (04:00, hora
del servidor) al estado de la instalación.

Solo para ti, la administración: https://$DEMO_DOMAIN/$(value DJANGO_ADMIN_URL)
  $(value DEMO_OWNER_EMAIL) · contraseña: $(value DEMO_OWNER_PASSWORD)

Secretos: $DEMO_DIR/infrastructure/production/.env (solo root).
Actualizar a la última versión: sudo $DEMO_DIR/infrastructure/demo/update.sh
================================================================================
SUMMARY
)"
printf '%s\n' "$summary" > "$STATE_DIR/credenciales.txt"
chmod 600 "$STATE_DIR/credenciales.txt"
printf '\n%s\n(Copia en %s)\n' "$summary" "$STATE_DIR/credenciales.txt"
}

main "$@"
