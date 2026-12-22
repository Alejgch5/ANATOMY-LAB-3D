# Despliegue

> **Plan para la Fase 10. No hay ningún despliegue en producción.** Hoy existen los ajustes
> de producción (`config/settings/production.py`), que las pruebas validan con
> `manage.py check --deploy`. La imagen Docker de producción todavía no está definida: el
> Dockerfile del backend solo tiene la etapa de desarrollo.

## Arquitectura objetivo (propuesta)

```mermaid
flowchart LR
  U[Usuarios] --> CF[Cloudflare<br/>DNS, TLS, CDN, WAF]
  CF -- "/" --> WEB[Web estática<br/>build de Vite]
  CF -- "/api" --> PX[Proxy inverso]
  PX --> APP[Backend Django<br/>Gunicorn, contenedores]
  APP --> PG[(PostgreSQL administrado)]
  APP --> RD[(Redis o Valkey)]
  WK[Workers y beat de Celery] --> RD
  WK --> PG
  CF -- "modelos 3D" --> S3[(Almacenamiento S3 compatible<br/>p. ej., Cloudflare R2)]
```

- **Mismo origen para la web y la API** (`https://<dominio>/` y `https://<dominio>/api/`):
  la cookie del refresh token sigue siendo de primera parte con `SameSite=Strict` y no hace
  falta CORS. Servirlos en dominios distintos exigiría cambiar la política de cookies y se
  desaconseja.
- **Entornos:** desarrollo (local), _staging_ (**propuesta**, réplica reducida para
  validar cada versión) y producción, con secretos y bases de datos separados.
- **Proveedores candidatos** (sección 20): GitHub, Cloudflare, Cloudflare R2, AWS S3,
  Vercel y un VPS compatible con Docker. Se elegirán tras evaluar costes, requisitos y
  disponibilidad; no se contratan servicios de pago durante el desarrollo local.

## Variables de entorno de producción

| Variable                                                                                            | Obligatoria         | Notas                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DJANGO_SETTINGS_MODULE=config.settings.production`                                                 | Sí                  | `wsgi.py` y `asgi.py` ya la usan por defecto                                                                                                                                                                                                                                                     |
| `DJANGO_SECRET_KEY`                                                                                 | Sí                  | 50 caracteres aleatorios o más; se rechazan las claves de desarrollo                                                                                                                                                                                                                             |
| `DJANGO_ALLOWED_HOSTS`                                                                              | Sí                  | Dominios públicos                                                                                                                                                                                                                                                                                |
| `CSRF_TRUSTED_ORIGINS`                                                                              | Sí                  | `https://<dominio>` (administración de Django)                                                                                                                                                                                                                                                   |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`               | Sí                  | Base de datos administrada                                                                                                                                                                                                                                                                       |
| `REDIS_URL`, `CELERY_BROKER_URL`                                                                    | Sí                  | Bases de datos distintas de Redis o instancias separadas                                                                                                                                                                                                                                         |
| `DJANGO_USE_X_FORWARDED_PROTO=true`                                                                 | Según el proxy      | Si el proxy termina TLS                                                                                                                                                                                                                                                                          |
| `DJANGO_NUM_PROXIES`                                                                                | Sí                  | Número de proxies inversos de confianza delante de Django (0 si no hay ninguno). Sin él, producción no arranca: la IP del cliente de los límites de peticiones se tomaría de `X-Forwarded-For` tal como llega                                                                                    |
| `DJANGO_ADMIN_URL`                                                                                  | Recomendable        | Ruta no predecible para la administración                                                                                                                                                                                                                                                        |
| `JWT_SIGNING_KEY`                                                                                   | Opcional            | Clave de firma separada de `SECRET_KEY`                                                                                                                                                                                                                                                          |
| `DJANGO_SECURE_HSTS_SECONDS`, `DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS`, `DJANGO_SECURE_HSTS_PRELOAD` | Opcional            | Por defecto: 1 año, subdominios sí, precarga no                                                                                                                                                                                                                                                  |
| `DJANGO_SECURE_SSL_REDIRECT`                                                                        | Opcional            | Por defecto `true`                                                                                                                                                                                                                                                                               |
| `AUTH_REFRESH_COOKIE_DOMAIN`, `AUTH_REFRESH_COOKIE_SAMESITE`                                        | Opcional            | Solo si cambia la topología                                                                                                                                                                                                                                                                      |
| `API_DOCS_ENABLED`                                                                                  | Opcional            | Por defecto `false` en producción                                                                                                                                                                                                                                                                |
| `CELERY_RESULT_BACKEND`                                                                             | Opcional            | Solo si alguna tarea necesita resultados                                                                                                                                                                                                                                                         |
| `RESEND_API_KEY`                                                                                    | Sí (con Resend)     | Clave de la API de Resend, el proveedor de correo de producción (decisión del 13-12-2026). Secreto del entorno; sin ella, producción no arranca                                                                                                                                                  |
| `DEFAULT_FROM_EMAIL`                                                                                | Sí                  | Remitente con un dominio propio **verificado en Resend** (SPF y DKIM). Producción no arranca con un buzón gratuito (gmail.com...) ni sin dominio                                                                                                                                                 |
| `EMAIL_BACKEND`                                                                                     | Opcional            | Por defecto `apps.core.mail.ResendEmailBackend`. El proveedor está desacoplado: cualquier backend de correo de Django sirve                                                                                                                                                                      |
| `ACCOUNTS_REQUIRE_VERIFIED_EMAIL`                                                                   | Opcional            | Por defecto `true` en producción: guardar el progreso y reportar errores exigen el correo confirmado                                                                                                                                                                                             |
| `BILLING_ENABLED`, `BILLING_PROVIDER`                                                               | No (hoy)            | Cobro de Plus (ADR 0049). Desactivado por defecto: producción no arranca con `BILLING_PROVIDER=simulated` ni con el cobro activado sin un proveedor real integrado, que es una decisión pendiente del responsable. `BILLING_GRACE_DAYS` (7) y `BILLING_CHECKOUT_TTL_MINUTES` (60) son opcionales |
| `ANATOMY_ASSETS_BASE_URL`                                                                           | Sí (con activos 3D) | Origen público (CDN) de los archivos de los activos 3D. Nunca `/dev-assets` (solo existe en desarrollo)                                                                                                                                                                                          |
| `AUTH_REFRESH_REUSE_LEEWAY_SECONDS`                                                                 | Opcional            | Margen de reutilización de refresh tokens (30 s por defecto; ADR 0017)                                                                                                                                                                                                                           |
| `THROTTLE_RATE_REPORTS`                                                                             | Opcional            | Límite de reportes de errores por usuario (20/hora por defecto)                                                                                                                                                                                                                                  |
| `DJANGO_LOG_LEVEL`, `DJANGO_DB_CONN_MAX_AGE`, `THROTTLE_RATE_*`, `JWT_*_LIFETIME_*`                 | Opcional            | Ajustes finos                                                                                                                                                                                                                                                                                    |

Los secretos se guardan en el gestor del proveedor (o en los secretos de GitHub Actions
para el despliegue), nunca en el repositorio.

### Correo con Resend (antes de abrir el registro)

Lo hace el responsable del proyecto: el código no crea cuentas, claves ni infraestructura.

1. Crear la cuenta de Resend y **verificar el dominio** del remitente (registros SPF y DKIM
   que indica Resend; conviene añadir DMARC).
2. Crear una clave de API con permiso solo de envío y guardarla como secreto
   `RESEND_API_KEY` en el gestor de la plataforma.
3. Definir `DEFAULT_FROM_EMAIL` con ese dominio (p. ej., `ANATOMY LAB 3D <no-reply@...>`).
4. Comprobar con una cuenta de prueba que llegan la verificación y el restablecimiento de la
   contraseña. Si Resend rechaza un envío, el registro lo explica (dominio sin verificar,
   límite de envíos...) sin mostrar la clave.

## Trabajo pendiente para la Fase 10

1. Imagen de producción del backend: etapa `production` con usuario sin privilegios,
   Gunicorn (ya fijado en `requirements/prod.txt`), `collectstatic` y comprobación de salud.
2. Servir los estáticos de la administración de Django (proxy, CDN o WhiteNoise: decisión
   pendiente).
3. Build de la web (`pnpm build`) publicado en el hosting estático con caché inmutable para
   los recursos con hash. El visor se descarga aparte (bloque `ViewerPage-*.js`) y
   `dist/decoders/` contiene los decodificadores Draco y Basis con su aviso de licencia: hay que
   servir `.wasm` como `application/wasm` y conviene cachearlos (no llevan hash en el nombre,
   así que la caché debe invalidarse al actualizar Three.js).
4. **Modelos 3D en la CDN:** rutas versionadas (`<región>/<versión>/...`), `Content-Type:
model/gltf-binary`, caché larga e inmutable y CORS que permita el origen de la web si la CDN
   está en otro dominio (el visor los descarga con `fetch`). Cada `AssetFile` registra su tamaño y
   su SHA-256: el visor rechaza un archivo que no coincida.
5. Celery: workers y un único proceso `beat` (en desarrollo ya existe el servicio `beat`;
   programa la purga diaria de refresh tokens).
6. Pipeline de despliegue en GitHub Actions: pruebas → imágenes → _staging_ → producción,
   con aprobación manual y vuelta atrás.
7. Migraciones compatibles hacia atrás (expandir y contraer) para desplegar sin cortes.
8. Copias de seguridad con recuperación a un instante dado y **restauración probada**.
9. Monitorización: métricas, registros centralizados, alertas y seguimiento de errores.
10. Cabeceras de seguridad en la CDN (incluida CSP, con lo que necesita el visor) y revisión de
    [SECURITY](SECURITY.md#pendientes).
11. Revisión legal de licencias antes del lanzamiento ([LICENSING](LICENSING.md)).

12. **App móvil** (Fase 7, [apps/mobile](../apps/mobile/README.md)). Publicarla en Google Play
    y en la App Store exige lo siguiente:
    - las cuentas de desarrollador de Apple y Google, la firma (clave de subida de Android y
      certificados de Apple) y el identificador definitivo (hoy `com.anatomylab3d.app`,
      provisional), que decide el responsable;
    - `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_ASSET_URL` con las direcciones HTTPS de producción en
      la compilación;
    - las fichas de las tiendas, la política de privacidad y la declaración de datos (Fase 8).

    La CI ya compila la app para Android e iOS, pero solo la variante de pruebas
    ([ADR 0044](decisions/0044-pruebas-de-la-app-en-android-e-ios.md)).

`ANATOMY_ALLOW_FICTITIOUS_CONTENT` no se configura: producción lo fuerza a `False`.

## Lista de comprobación antes del lanzamiento

```bash
DJANGO_SETTINGS_MODULE=config.settings.production python manage.py check --deploy --fail-level WARNING
python manage.py migrate --plan
```

- [ ] `check --deploy` sin avisos con las variables reales.
- [ ] HTTPS forzado y HSTS activo.
- [ ] `API_DOCS_ENABLED=false` y ruta de administración no predecible.
- [ ] Copia de seguridad reciente y restauración probada.
- [ ] Alertas configuradas para `/api/v1/health/` y para los errores.
- [ ] Atribuciones de licencias visibles en la aplicación (el visor muestra la de cada modelo).
- [ ] Ningún activo ficticio publicado y `ANATOMY_ASSETS_BASE_URL` apuntando a la CDN.
