# Despliegue

> **Preparado para lanzarse, sin desplegar.** Las imágenes de producción, el compose de un
> servidor, la prueba de humo, las copias cifradas y su restauración existen y la CI los prueba
> en cada envío (Fase 10). **No hay ningún entorno de producción**: elegir el proveedor, el
> dominio y crear las cuentas y los secretos es una decisión del responsable
> ([ADR 0051](decisions/0051-produccion-topologia-y-proveedores.md)). El día a día de un
> entorno ya desplegado está en el [manual de operación](OPERATIONS.md).

## Arquitectura

```mermaid
flowchart LR
  U[Usuarios] --> CDN[CDN<br/>DNS, TLS, caché, WAF]
  CDN --> WEB[Imagen web<br/>Nginx: SPA, cabeceras, CSP]
  WEB -- "/api, /admin, /static" --> APP[Imagen backend<br/>Gunicorn + WhiteNoise]
  APP --> PG[(PostgreSQL 17<br/>administrado)]
  APP --> RD[(Redis 7)]
  WK[Worker y beat de Celery<br/>misma imagen] --> RD
  WK --> PG
  CDN -- "modelos 3D" --> S3[(Almacenamiento S3 compatible<br/>con versiones)]
  BK[Copias cifradas con age] --> S3B[(Otra cuenta S3)]
  PG -.-> BK
```

- **Mismo origen** para la web, la API y la administración (`https://<dominio>/`, `/api/`,
  `/admin/`): la cookie del refresh token es de primera parte con `SameSite=Strict` y no hace
  falta CORS. Servirlos en dominios distintos exigiría cambiar la política de cookies y se
  desaconseja.
- Los **modelos 3D** se sirven desde el almacenamiento S3 compatible a través de la CDN, en otro
  origen (`ASSETS_ORIGIN`), que la CSP de la web admite de forma explícita.
- **Entornos:** desarrollo (local), _staging_ (réplica reducida para validar cada versión y para
  los simulacros de restauración; **propuesta**) y producción, con secretos y bases de datos
  separados.

## Artefactos

| Artefacto                                                      | Qué es                                                                                                                                               |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `infrastructure/docker/backend/Dockerfile`, etapa `production` | Backend: Gunicorn, WhiteNoise para los estáticos de la administración, usuario sin privilegios (uid 10001), comprobación de salud HTTP               |
| `infrastructure/docker/web/Dockerfile`, etapa `production`     | Web: el build de Vite servido por Nginx sin privilegios, con las cabeceras de seguridad, la CSP, la caché por tipo de archivo y el proxy a la API    |
| `infrastructure/production/compose.yml` y `.env.example`       | Forma A (un servidor con Docker): web, backend, worker, beat, migraciones como paso aparte y, con el perfil `autonomo`, PostgreSQL y Redis           |
| `infrastructure/production/smoke-test.sh`                      | Prueba de humo de un despliegue (web, CSP, caché, API, administración, estáticos y redirección a HTTPS)                                              |
| `scripts/backup/`                                              | Copia cifrada, restauración en una base de datos vacía y comparación de recuentos ([ADR 0054](decisions/0054-copias-de-seguridad-y-restauracion.md)) |
| `scripts/perf/load_test.py`                                    | Prueba de carga ligera para dimensionar el servidor (línea base en [TESTING](TESTING.md#rendimiento))                                                |

Las decisiones están en los ADR [0051](decisions/0051-produccion-topologia-y-proveedores.md)
(topología y proveedores), [0052](decisions/0052-imagenes-de-produccion.md) (imágenes),
[0053](decisions/0053-observabilidad.md) (observabilidad) y
[0054](decisions/0054-copias-de-seguridad-y-restauracion.md) (copias de seguridad).

## Elegir los proveedores

La sección 20 del documento maestro propone como candidatos GitHub, Cloudflare, Cloudflare R2,
AWS S3, Vercel y un VPS compatible con Docker, y pide **elegir después de evaluar costes,
requisitos y disponibilidad**. Esta matriz recoge los requisitos que salen del código; el coste
mensual se rellena con las tarifas vigentes el día de contratar (**aquí no se escriben
precios**: cambian y no se han consultado).

| Requisito                    | Mínimo que exige el producto                                                                                     | Proveedor elegido | Coste mensual estimado |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------- |
| Contenedores                 | Ejecutar dos imágenes Linux (amd64), variables de entorno y secretos, comprobación de salud, reinicio automático |                   |                        |
| PostgreSQL                   | Versión 17 administrada, **recuperación a un instante dado**, cifrado en reposo, conexiones TLS                  |                   |                        |
| Redis                        | Redis 7 o Valkey compatible, dos bases de datos lógicas (caché y cola de Celery)                                 |                   |                        |
| Almacenamiento S3 compatible | Versiones de objetos, rutas versionadas para los modelos 3D, delante de la CDN                                   |                   |                        |
| Almacenamiento de las copias | **Otra cuenta** S3 compatible, con versiones y retención (30 diarias y 12 mensuales, propuesta)                  |                   |                        |
| CDN y HTTPS                  | TLS en el dominio, caché que respete `Cache-Control`, envío de `X-Forwarded-For` y `X-Forwarded-Proto`           |                   |                        |
| Registros                    | Conservar la salida estándar en JSON y buscar por `request_id` (30 días como mínimo, propuesta)                  |                   |                        |
| Monitor de disponibilidad    | Comprobar `/api/v1/health/` y `/api/v1/health/scheduler/` cada minuto y avisar                                   |                   |                        |
| Correo                       | Resend (decisión del 13-12-2026) con el dominio verificado                                                       | Resend            |                        |
| Seguimiento de errores       | Opcional: Sentry o un servicio compatible con su SDK ([ADR 0053](decisions/0053-observabilidad.md))              |                   |                        |
| Región                       | La que fije la política de privacidad (pendiente, Fase 8)                                                        |                   |                        |

**Tamaño inicial orientativo** (línea base medida el 22-12-2026, todo en una máquina de 4
vCPU): 8 procesos de Gunicorn atienden unas 300 peticiones por segundo de la API pública con un
p95 de 58 ms; con 32 conexiones simultáneas se satura (210 por segundo, p95 de 410 ms). Un
servidor de 2–4 vCPU y 4 GB con la base de datos administrada aparte basta para empezar; se
ajusta con la carga real.

## Variables de entorno de producción

Plantilla completa: [`infrastructure/production/.env.example`](../infrastructure/production/.env.example).

| Variable                                                                                            | Obligatoria         | Notas                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DJANGO_SETTINGS_MODULE=config.settings.production`                                                 | Sí                  | La imagen de producción ya la define                                                                                                                                                                                                                                                             |
| `DJANGO_SECRET_KEY`                                                                                 | Sí                  | 50 caracteres aleatorios o más; se rechazan las claves de desarrollo                                                                                                                                                                                                                             |
| `DJANGO_ALLOWED_HOSTS`                                                                              | Sí                  | Dominios públicos                                                                                                                                                                                                                                                                                |
| `CSRF_TRUSTED_ORIGINS`                                                                              | Sí                  | `https://<dominio>` (administración de Django)                                                                                                                                                                                                                                                   |
| `WEB_APP_URL`                                                                                       | Sí                  | `https://<dominio>`: los enlaces de los correos                                                                                                                                                                                                                                                  |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`               | Sí                  | Base de datos administrada                                                                                                                                                                                                                                                                       |
| `REDIS_URL`, `CELERY_BROKER_URL`                                                                    | Sí                  | Bases de datos distintas de Redis o instancias separadas                                                                                                                                                                                                                                         |
| `DJANGO_USE_X_FORWARDED_PROTO=true`                                                                 | Sí (detrás de TLS)  | La CDN termina TLS; Nginx reenvía `X-Forwarded-Proto`                                                                                                                                                                                                                                            |
| `DJANGO_NUM_PROXIES`                                                                                | Sí                  | Proxies de confianza delante de Django: **2** con CDN + Nginx de la imagen web (forma A), 1 sin CDN. Sin él, producción no arranca: la IP de los límites de peticiones se tomaría de `X-Forwarded-For` tal como llega                                                                            |
| `DJANGO_ADMIN_URL`                                                                                  | Recomendable        | Ruta no predecible para la administración, **siempre bajo `admin/`** (p. ej., `admin/gestion-xxxxxxxx/`): la web solo reenvía `/api/`, `/admin/` y `/static/` al backend, y producción no arranca con otra. Vacía o sin definir: `admin/`                                                        |
| `JWT_SIGNING_KEY`                                                                                   | Opcional            | Clave de firma separada de `SECRET_KEY`                                                                                                                                                                                                                                                          |
| `DJANGO_SECURE_HSTS_SECONDS`, `DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS`, `DJANGO_SECURE_HSTS_PRELOAD` | Opcional            | Por defecto: 1 año, subdominios sí, precarga no (difícil de revertir; activarla es una decisión)                                                                                                                                                                                                 |
| `DJANGO_SECURE_SSL_REDIRECT`                                                                        | Opcional            | Por defecto `true`. Las rutas de salud (`/api/v1/health/...`) no se redirigen, para las comprobaciones internas                                                                                                                                                                                  |
| `DJANGO_LOG_FORMAT`, `DJANGO_LOG_LEVEL`                                                             | Opcional            | `json` por defecto en producción (una línea por evento con `request_id`); `standard` para leerlo a mano                                                                                                                                                                                          |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE`                                     | Opcional            | Seguimiento de errores ([ADR 0053](decisions/0053-observabilidad.md)): solo se activa con el DSN; sin datos personales, cabeceras sensibles, cuerpos ni consultas. Trazas desactivadas por defecto (0,0)                                                                                         |
| `SCHEDULER_MAX_AGE_SECONDS`                                                                         | Opcional            | Antigüedad máxima del latido de `beat` antes de que `/api/v1/health/scheduler/` responda 503 (300 s)                                                                                                                                                                                             |
| `WEB_CONCURRENCY`, `GUNICORN_THREADS`, `PORT`                                                       | Opcional            | Procesos de Gunicorn (por defecto 2 × CPU + 1, máximo 8), hilos por proceso (1) y puerto (8000)                                                                                                                                                                                                  |
| `AUTH_REFRESH_COOKIE_DOMAIN`, `AUTH_REFRESH_COOKIE_SAMESITE`                                        | Opcional            | Solo si cambia la topología                                                                                                                                                                                                                                                                      |
| `API_DOCS_ENABLED`                                                                                  | Opcional            | Por defecto `false` en producción                                                                                                                                                                                                                                                                |
| `CELERY_RESULT_BACKEND`                                                                             | Opcional            | Solo si alguna tarea necesita resultados                                                                                                                                                                                                                                                         |
| `RESEND_API_KEY`                                                                                    | Sí (con Resend)     | Clave de la API de Resend (decisión del 13-12-2026). Secreto del entorno; sin ella, producción no arranca                                                                                                                                                                                        |
| `DEFAULT_FROM_EMAIL`                                                                                | Sí                  | Remitente con un dominio propio **verificado en Resend** (SPF y DKIM). Producción no arranca con un buzón gratuito (gmail.com...) ni sin dominio                                                                                                                                                 |
| `EMAIL_BACKEND`                                                                                     | Opcional            | Por defecto `apps.core.mail.ResendEmailBackend`. El proveedor está desacoplado: cualquier backend de correo de Django sirve                                                                                                                                                                      |
| `ACCOUNTS_REQUIRE_VERIFIED_EMAIL`                                                                   | Opcional            | Por defecto `true` en producción: guardar el progreso y reportar errores exigen el correo confirmado                                                                                                                                                                                             |
| `BILLING_ENABLED`, `BILLING_PROVIDER`                                                               | No (hoy)            | Cobro de Plus (ADR 0049). Desactivado por defecto: producción no arranca con `BILLING_PROVIDER=simulated` ni con el cobro activado sin un proveedor real integrado, que es una decisión pendiente del responsable. `BILLING_GRACE_DAYS` (7) y `BILLING_CHECKOUT_TTL_MINUTES` (60) son opcionales |
| `ANATOMY_ASSETS_BASE_URL`                                                                           | Sí (con activos 3D) | Origen público (CDN) de los archivos de los activos 3D. Nunca `/dev-assets` (solo existe en desarrollo)                                                                                                                                                                                          |
| `AUTH_REFRESH_REUSE_LEEWAY_SECONDS`                                                                 | Opcional            | Margen de reutilización de refresh tokens (30 s por defecto; ADR 0017)                                                                                                                                                                                                                           |
| `THROTTLE_RATE_ANON`, `THROTTLE_RATE_USER`                                                          | Opcional            | 120 y 600 peticiones por minuto. **Las dos se aplican por IP a los visitantes anónimos**: una universidad que navega sin sesión detrás de una sola IP (NAT) puede necesitar subirlas                                                                                                             |
| `THROTTLE_RATE_*`, `JWT_*_LIFETIME_*`, `DJANGO_DB_CONN_MAX_AGE`                                     | Opcional            | Ajustes finos (reportes, invitaciones, códigos de curso, pagos...)                                                                                                                                                                                                                               |

Imagen web: `BACKEND_UPSTREAM` (host y puerto del backend, `backend:8000` por defecto) y
`ASSETS_ORIGIN` (origen de los modelos 3D que admite la CSP; vacío si se sirven desde el mismo
origen). `ANATOMY_ALLOW_FICTITIOUS_CONTENT` no se configura: producción lo fuerza a `False`.

Los secretos se guardan en el gestor del proveedor (o en los secretos de GitHub Actions para el
despliegue), nunca en el repositorio. La CI busca secretos en todo el historial con gitleaks.

## Demostración pública

Para enseñar el producto antes de la producción hay una demostración que se instala en un
servidor con un solo comando, con los ejemplos FICTICIOS, el pago simulado, HTTPS automático y
reinicio nocturno: ver [DEMO](DEMO.md) ([ADR 0055](decisions/0055-demostracion-publica.md)).
Usa estas mismas imágenes y este compose, con una superposición.

## Forma A: un servidor con Docker

1. **Servidor**: Linux con Docker y el plugin de Compose, con el puerto de la web
   (`WEB_PORT`) accesible solo desde la CDN o el proxy que termina TLS.
2. **DNS y CDN**: el dominio apunta a la CDN; la CDN reenvía todo al servidor y respeta las
   cabeceras de caché de Nginx. Los modelos 3D, en el almacenamiento S3 compatible detrás de
   la CDN (rutas versionadas, `Content-Type: model/gltf-binary`, CORS que admita el origen de
   la web).
3. **Imágenes**: construirlas desde el commit que se publica (o descargarlas del registro,
   cuando exista el flujo de despliegue) y etiquetarlas con la versión:

   ```bash
   docker build --target production -f infrastructure/docker/backend/Dockerfile -t anatomy-lab-3d/backend:1.0.0 apps/backend
   ```

   ```bash
   docker build --target production -f infrastructure/docker/web/Dockerfile -t anatomy-lab-3d/web:1.0.0 .
   ```

4. **Variables**: copiar `infrastructure/production/.env.example` a `.env` en el servidor,
   rellenarlo (con `BACKEND_IMAGE` y `WEB_IMAGE` en la versión) y protegerlo (`chmod 600`).
5. **Migraciones** (paso de publicación, antes de arrancar la versión nueva):

   ```bash
   docker compose --profile release run --rm migrate
   ```

6. **Arranque**: `docker compose up -d --wait` (con PostgreSQL y Redis en el mismo servidor,
   `docker compose --profile autonomo up -d --wait` y `POSTGRES_HOST=db`).
7. **Primera cuenta de administración**:

   ```bash
   docker compose exec backend python manage.py createsuperuser
   ```

8. **Prueba de humo** contra el dominio real:

   ```bash
   infrastructure/production/smoke-test.sh https://tu-dominio tu-dominio
   ```

9. **Copias y monitor**: programar la copia diaria y el monitor de disponibilidad
   ([manual de operación](OPERATIONS.md)).

La CI hace los pasos 3 a 8 en cada envío con secretos ficticios de un solo uso (trabajo
«Producción»).

## Forma B: plataforma de contenedores y hosting estático

- **Backend**: la imagen del backend en la plataforma, con la orden por defecto (Gunicorn) para
  la web y `celery -A config worker` y `celery -A config beat --schedule /tmp/celerybeat-schedule`
  para los procesos de Celery (**un solo** `beat`). Las migraciones, como tarea de publicación
  (`python manage.py migrate --noinput`). La salud: `python manage.py healthcheck --http`.
- **Web**: el build (`pnpm --filter @anatomy-lab/web build`, carpeta `apps/web/dist` sin los
  `.map`) en el hosting estático, que debe reproducir lo que hace la configuración de Nginx de
  la imagen web (`infrastructure/docker/web/nginx/`):
  - las cabeceras de seguridad y la CSP de `security-headers.inc.template`, con el origen de los
    modelos 3D;
  - la caché: `index.html` sin caché, `/assets/` inmutable un año, `/decoders/` un día,
    `.wasm` como `application/wasm` y `.glb` como `model/gltf-binary`;
  - la vuelta a `index.html` de las rutas de la SPA;
  - `/api/`, `/admin/` y `/static/` reenviados al backend **en el mismo dominio** (regla de la
    CDN o del hosting), con `X-Forwarded-For` y `X-Forwarded-Proto`.
- Ajustar `DJANGO_NUM_PROXIES` a los proxies reales que haya delante de Django.

## Publicar una versión

1. Todo en verde en la CI para el commit (pruebas, E2E en tres navegadores, imágenes,
   producción y seguridad).
2. **Migraciones compatibles hacia atrás** (expandir y contraer): primero se añaden columnas o
   tablas que la versión anterior ignora; lo que se borra, en una versión posterior. Así las
   migraciones se aplican antes de cambiar el código sin cortar el servicio.
3. Copia de seguridad manual antes de una migración delicada.
4. `migrate` (paso 5), después las imágenes nuevas (`docker compose up -d --wait`) y la prueba
   de humo.
5. **Vuelta atrás**: volver a las etiquetas anteriores de `BACKEND_IMAGE` y `WEB_IMAGE` y
   `docker compose up -d --wait`. Con migraciones de expansión no hace falta tocar la base de
   datos; si hiciera falta, restaurar en una base de datos nueva
   ([manual de operación](OPERATIONS.md#restaurar-una-copia)).

## Flujo de despliegue continuo (pendiente del proveedor)

La CI ya construye y prueba las imágenes, pero no las publica: el flujo se escribe cuando el
responsable elija el proveedor y cree sus credenciales. Pasos previstos:

1. Al etiquetar una versión (`v*`), construir las imágenes y publicarlas en el registro elegido
   (p. ej., GitHub Container Registry), con la versión y el commit como etiquetas.
2. Desplegar en _staging_ (migraciones, arranque, prueba de humo).
3. **Aprobación manual** (entorno protegido de GitHub) y despliegue en producción.
4. Prueba de humo y aviso; vuelta atrás con las etiquetas anteriores.

Los secretos del flujo (acceso al registro y al servidor o a la plataforma) se guardan como
secretos de entorno de GitHub Actions.

## Correo con Resend (antes de abrir el registro)

Lo hace el responsable del proyecto: el código no crea cuentas, claves ni infraestructura.

1. Crear la cuenta de Resend y **verificar el dominio** del remitente (registros SPF y DKIM
   que indica Resend; conviene añadir DMARC).
2. Crear una clave de API con permiso solo de envío y guardarla como secreto
   `RESEND_API_KEY` en el gestor de la plataforma.
3. Definir `DEFAULT_FROM_EMAIL` con ese dominio (p. ej., `ANATOMY LAB 3D <no-reply@...>`).
4. Comprobar con una cuenta de prueba que llegan la verificación y el restablecimiento de la
   contraseña. Si Resend rechaza un envío, el registro lo explica (dominio sin verificar,
   límite de envíos...) sin mostrar la clave.

## App móvil

Fase 7, [apps/mobile](../apps/mobile/README.md). Publicarla en Google Play y en la App Store
exige lo siguiente:

- las cuentas de desarrollador de Apple y Google, la firma (clave de subida de Android y
  certificados de Apple) y el identificador definitivo (hoy `com.anatomylab3d.app`,
  provisional), que decide el responsable;
- `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_ASSET_URL` con las direcciones HTTPS de producción en la
  compilación;
- las fichas de las tiendas, la política de privacidad y la declaración de datos (Fase 8).

La CI ya compila la app para Android e iOS, pero solo la variante de pruebas
([ADR 0044](decisions/0044-pruebas-de-la-app-en-android-e-ios.md)).

## Lista de comprobación antes del lanzamiento

```bash
docker compose exec backend python manage.py check --deploy --fail-level WARNING
```

```bash
docker compose --profile release run --rm migrate python manage.py migrate --plan
```

- [ ] Proveedores elegidos con la matriz y cuentas creadas por el responsable.
- [ ] `check --deploy` sin avisos con las variables reales (la CI lo comprueba con las ficticias).
- [ ] HTTPS forzado y HSTS activo; la prueba de humo pasa contra el dominio real.
- [ ] `API_DOCS_ENABLED=false` y ruta de administración no predecible.
- [ ] Copia diaria programada, clave privada de age guardada fuera del servidor y **una
      restauración probada** con la copia real.
- [ ] Monitor de disponibilidad sobre `/api/v1/health/` y `/api/v1/health/scheduler/`, y
      registros conservados.
- [ ] Correo de Resend verificado (registro, verificación y restablecimiento).
- [ ] Atribuciones de licencias visibles (el visor muestra la de cada modelo) y revisión legal
      ([LICENSING](LICENSING.md)), política de privacidad y condiciones publicadas.
- [ ] Ningún activo ficticio publicado y `ANATOMY_ASSETS_BASE_URL` apuntando a la CDN.
- [ ] Revisión académica del contenido según la política aprobada (el contenido real sigue
      marcado como pendiente de revisión; [ROADMAP](ROADMAP.md)).
