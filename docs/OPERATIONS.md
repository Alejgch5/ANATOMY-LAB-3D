# Manual de operación

> Cómo vigilar, mantener y recuperar un entorno desplegado (Fase 10). **Hoy no hay ningún
> entorno de producción**: este manual se estrena con el primer despliegue
> ([DEPLOYMENT](DEPLOYMENT.md)). Las órdenes suponen la forma A (un servidor con Docker y
> `infrastructure/production/compose.yml`); en la forma B, sus equivalentes en la plataforma.

## Señales de salud

| Señal                                   | Qué comprueba                                                                                  | Uso                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `GET /api/v1/health/live/`              | Que el proceso responde (sin consultar dependencias)                                           | Reinicio automático de la plataforma (_liveness_)            |
| `GET /api/v1/health/`                   | PostgreSQL y Redis; `503` y la comprobación que falla si alguno no responde                    | Monitor de disponibilidad y balanceador (_readiness_)        |
| `GET /api/v1/health/scheduler/`         | El latido de `beat` (tarea `core.heartbeat`, cada minuto); `503` si falta o tiene más de 300 s | Monitor: avisa si las tareas periódicas se paran             |
| `python manage.py healthcheck [--http]` | Las mismas comprobaciones desde dentro del contenedor (con `--http`, la web de Gunicorn)       | `HEALTHCHECK` de las imágenes y de los servicios del compose |
| `GET /healthz` (imagen web)             | Que Nginx responde                                                                             | `HEALTHCHECK` de la imagen web                               |

Las rutas de salud no se redirigen a HTTPS (comprobaciones internas por HTTP) ni tienen límite
de peticiones, y responden con `Cache-Control: no-store`.

Tareas periódicas que programa `beat` (un solo proceso `beat` en todo el entorno):

| Tarea                           | Cuándo          | Qué hace                                                    |
| ------------------------------- | --------------- | ----------------------------------------------------------- |
| `core.heartbeat`                | Cada minuto     | Latido que vigila `/api/v1/health/scheduler/` (ADR 0053)    |
| `accounts.flush_expired_tokens` | Cada día, 03:17 | Purga los refresh tokens caducados                          |
| `assessments.release_results`   | Cada 10 minutos | Publica los resultados de los exámenes al cerrar (ADR 0046) |
| `subscriptions.expire`          | Cada hora, :23  | Cierra las suscripciones vencidas (ADR 0049)                |

## Registros

Todos los procesos escriben en la salida estándar **una línea JSON por evento**:

- **Django y Celery:** `time`, `level`, `logger`, `message`, `request_id` y, según el caso,
  `status_code`, `task_id`, `task_name`, `exception` (la traza) y `stack`.
- **Gunicorn (acceso):** `time`, `method`, `path`, `status`, `bytes`, `duration_ms`,
  `request_id`.
- **Nginx (acceso):** `time`, `method`, `path`, `status`, `bytes`, `duration_s`, `upstream_s`,
  `request_id`.

No se registran las consultas (`?...`), los agentes de usuario ni los cuerpos. Cada respuesta
lleva `X-Request-ID`: con ese valor se sigue una petición por Nginx y Django.

```bash
docker compose logs --since 1h web backend | grep '"request_id":"VALOR"'
```

Para leerlos a mano, `DJANGO_LOG_FORMAT=standard` cambia los de Django al formato de texto
(también con el identificador).

## Alertas recomendadas

| Señal                                          | Umbral (propuesta)            | Ir a                                                    |
| ---------------------------------------------- | ----------------------------- | ------------------------------------------------------- |
| `/api/v1/health/` responde `503` o no responde | 2 comprobaciones seguidas     | [La API no está sana](#la-api-no-está-sana)             |
| `/api/v1/health/scheduler/` responde `503`     | 2 comprobaciones seguidas     | [Tareas periódicas paradas](#tareas-periódicas-paradas) |
| Respuestas `5xx` en los registros              | Más del 1 % durante 5 minutos | [Errores 5xx](#errores-5xx)                             |
| Latencia p95 de la API (`duration_ms`)         | Más de 1 s durante 10 minutos | [Lentitud](#lentitud)                                   |
| Respuestas `429` en los registros              | Aumento brusco                | [Muchos 429](#muchos-429)                               |
| Última copia de seguridad                      | Más de 26 horas               | [Copias de seguridad](#copias-de-seguridad)             |
| Disco del servidor                             | Más del 80 %                  | Registros, imágenes antiguas (`docker image prune`)     |

Con `SENTRY_DSN` configurado, los errores llegan también al seguimiento de errores con su
`request_id`.

## Incidentes

### La API no está sana

1. El cuerpo de `/api/v1/health/` dice qué comprobación falla (base de datos o caché).
2. `docker compose ps` y `docker compose logs --since 15m backend`.
3. Base de datos: estado del servicio administrado (conexiones, almacenamiento, mantenimiento) o
   `docker compose logs db` en el perfil autónomo. Redis: lo mismo.
4. Si el problema era temporal, los contenedores se recuperan solos; si no, reiniciar el
   servicio afectado (`docker compose restart backend`).

### Tareas periódicas paradas

1. `docker compose ps beat worker`: los dos tienen que estar `healthy`.
2. `docker compose logs --since 15m beat worker`: ¿`core.heartbeat` se programa (beat) y se
   ejecuta (worker)?
3. Comprobar que solo hay **un** `beat` en todo el entorno y que Redis (la cola) responde.
4. `docker compose restart beat worker`. El latido vuelve en un minuto.

### Errores 5xx

1. Tomar el `request_id` de una respuesta fallida (cabecera `X-Request-ID`) o de los registros
   de Nginx y buscar su traza en los de Django.
2. Si empezó con una versión nueva, **volver a la anterior**
   ([DEPLOYMENT](DEPLOYMENT.md#publicar-una-versión)) y corregir después.

### Lentitud

1. Comparar con la línea base de [TESTING](TESTING.md#rendimiento) (`scripts/perf/load_test.py`
   contra _staging_, nunca contra producción en horas de uso).
2. Uso de CPU y memoria de los contenedores (`docker stats`) y consultas lentas de la base de
   datos (panel del proveedor).
3. Más procesos de Gunicorn (`WEB_CONCURRENCY`) si la CPU lo permite, o un servidor mayor. Las
   consultas por petición de los endpoints principales tienen un presupuesto con pruebas
   (`tests/core/test_query_budget.py`).

### Muchos 429

1. Si afecta a todos los usuarios a la vez, `DJANGO_NUM_PROXIES` puede ser menor que el número
   real de proxies: todos parecerían venir de la IP de la CDN y compartirían el límite.
2. Si afecta a una institución que navega sin sesión detrás de una sola IP, subir
   `THROTTLE_RATE_ANON` (y `THROTTLE_RATE_USER`, que DRF también aplica por IP a los visitantes).

### Los correos no llegan

1. Los registros de Django explican el rechazo de Resend (dominio sin verificar, límite de
   envíos...) sin mostrar la clave.
2. Panel de Resend: estado del dominio (SPF, DKIM) y del envío.

## Copias de seguridad

Primera línea: la recuperación a un instante dado de PostgreSQL administrado (procedimiento del
proveedor). Segunda línea: copias diarias cifradas en otra cuenta
([ADR 0054](decisions/0054-copias-de-seguridad-y-restauracion.md)).

### Claves de cifrado

El responsable genera el par **en su equipo**, no en el servidor:

```bash
age-keygen -o clave-copias-anatomy-lab.txt
```

```bash
age-keygen -y clave-copias-anatomy-lab.txt
```

La segunda orden imprime la clave pública (`age1...`), la única que va al servidor
(`BACKUP_AGE_RECIPIENT`). La privada se guarda fuera del servidor (gestor de contraseñas o
dispositivo cifrado, con una segunda copia): sin ella no se puede restaurar ninguna copia.

### Programar la copia diaria

Con PostgreSQL en el mismo servidor (perfil `autonomo`), `pg_dump` del contenedor (misma
versión que el servidor). Ejemplo de `crontab` del usuario que despliega:

```bash
15 3 * * * cd /srv/anatomy-lab && set -a && . ./.env && set +a && PG_DUMP="docker compose exec -T db pg_dump" BACKUP_AGE_RECIPIENT=age1... BACKUP_DIR=/srv/copias BACKUP_S3_URI=s3://cubo-de-copias/anatomy-lab/ BACKUP_S3_ENDPOINT=https://endpoint-s3 scripts/backup/backup-postgres.sh >> /var/log/anatomy-lab-copias.log 2>&1
```

Con PostgreSQL administrado, `pg_dump` 17 instalado en el servidor o
`PG_DUMP="docker run --rm -i -e PGPASSWORD postgres:17-alpine pg_dump"`. La subida usa la CLI
de AWS con las credenciales de la **otra cuenta**, con permiso solo de escritura. La retención
(30 diarias y 12 mensuales, propuesta) se configura con las reglas de ciclo de vida del cubo,
que debe tener activadas las versiones de objetos.

### Restaurar una copia

**Nunca encima de la base de datos de producción**: el script se niega a escribir en una base
de datos con tablas.

1. Descargar la copia y su `.sha256` del almacenamiento.
2. Crear una base de datos vacía (`createdb anatomy_lab_restaurada`, o en el panel del
   proveedor).
3. Restaurar (comprueba la suma SHA-256 antes de descifrar):

   ```bash
   BACKUP_AGE_IDENTITY=clave-copias-anatomy-lab.txt RESTORE_DB=anatomy_lab_restaurada POSTGRES_USER=anatomy_lab scripts/backup/restore-postgres.sh anatomy-lab-anatomy_lab-AAAAMMDDTHHMMSSZ.dump.age
   ```

4. Comprobar que no faltan migraciones (`POSTGRES_DB=anatomy_lab_restaurada python manage.py
migrate --check`) y, si el origen sigue disponible, los recuentos de todas las tablas:

   ```bash
   POSTGRES_USER=anatomy_lab scripts/backup/compare-databases.sh anatomy_lab anatomy_lab_restaurada
   ```

5. Para volver a servir con ella, apuntar `POSTGRES_DB` a la restaurada y reiniciar
   (`docker compose up -d --wait`); o usarla solo para recuperar datos concretos.

La CI hace esta misma restauración en cada envío con la base de datos de las E2E.

### Simulacro trimestral

Cada tres meses, en _staging_: restaurar la última copia real siguiendo el apartado anterior,
arrancar la aplicación contra ella, pasar la prueba de humo y anotar el resultado.

| Fecha | Copia usada | Duración | Resultado | Quién |
| ----- | ----------- | -------- | --------- | ----- |
|       |             |          |           |       |

## Rotación de secretos

| Secreto                   | Cómo                                                                                                                      | Efecto                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `DJANGO_SECRET_KEY`       | Generar otra (50 caracteres aleatorios o más), guardarla y reiniciar backend, worker y beat                               | Caducan los enlaces de los correos pendientes y, sin `JWT_SIGNING_KEY` aparte, todas las sesiones |
| `JWT_SIGNING_KEY`         | Igual                                                                                                                     | Todas las sesiones se cierran (hay que volver a entrar)                                           |
| `POSTGRES_PASSWORD`       | Cambiarla en el proveedor, después en `.env`, y reiniciar                                                                 | Corte breve                                                                                       |
| `RESEND_API_KEY`          | Crear otra en Resend, guardarla, reiniciar y revocar la anterior                                                          | Ninguno                                                                                           |
| Clave de las copias (age) | Generar otro par y cambiar `BACKUP_AGE_RECIPIENT`; conservar la privada anterior mientras queden copias cifradas con ella | Ninguno                                                                                           |
| `SENTRY_DSN`              | Regenerarlo en el servicio                                                                                                | Ninguno                                                                                           |

Ante cualquier sospecha de filtración: rotar, revisar los registros por `request_id` y anotar
el incidente.

## Mantenimiento periódico

| Frecuencia | Tarea                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cada envío | La CI audita dependencias y secretos (trabajo «Seguridad»). Recomendado: programarlo también una vez por semana (`schedule`) cuando el flujo esté en la rama principal, porque los avisos nuevos aparecen sin cambiar el código |
| Mensual    | Actualizar dependencias (`uv pip compile` y `pnpm update`), reconstruir las imágenes para recibir los parches de sus imágenes base y publicar como una versión normal                                                           |
| Trimestral | Simulacro de restauración                                                                                                                                                                                                       |
| Anual      | Revisar este manual, las alertas y los umbrales con la carga real                                                                                                                                                               |
