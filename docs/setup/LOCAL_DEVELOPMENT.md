# Entorno de desarrollo local (Windows 11)

Guía para preparar un equipo Windows 11 y ejecutar ANATOMY LAB 3D en local. También sirve
para Linux, macOS y WSL con los comandos equivalentes indicados.

> **Estado de verificación.** El stack completo (Docker Compose, pruebas y E2E) se ha
> verificado en Linux. Los pasos propios de Windows (instalación con `winget`, el script
> `verify-environment.ps1` y Docker Desktop sobre WSL2) aún no se han ejecutado en un equipo
> Windows; ver el [informe de la Fase 1](../reports/PHASE_1_REPORT.md#limitaciones-de-la-verificación).

## Índice

1. [Requisitos del equipo](#1-requisitos-del-equipo)
2. [Instalar las herramientas](#2-instalar-las-herramientas)
3. [Configurar Windows y Git](#3-configurar-windows-y-git)
4. [Obtener el código y verificar el entorno](#4-obtener-el-código-y-verificar-el-entorno)
5. [Modo A: todo en Docker (recomendado)](#5-modo-a-todo-en-docker-recomendado)
6. [Modo B: híbrido (servicios en Docker, código nativo)](#6-modo-b-híbrido-servicios-en-docker-código-nativo)
7. [Comandos habituales](#7-comandos-habituales)
8. [Direcciones y servicios](#8-direcciones-y-servicios)
9. [Solución de problemas](#9-solución-de-problemas)

## 1. Requisitos del equipo

| Recurso        | Mínimo                    | Recomendado               |
| -------------- | ------------------------- | ------------------------- |
| Sistema        | Windows 11 22H2 (64 bits) | Windows 11 al día         |
| Virtualización | Activada en la BIOS/UEFI  | —                         |
| Memoria RAM    | 8 GB                      | 16 GB (Docker usa 4-6 GB) |
| Disco libre    | 20 GB                     | 40 GB en SSD              |
| Puertos libres | 5432, 6379, 8000 y 5173   | —                         |

## 2. Instalar las herramientas

Abre **PowerShell** (no hace falta que sea como administrador salvo donde se indica) e
instala con `winget`:

```powershell
winget install --id Git.Git -e
winget install --id Schniz.fnm -e
winget install --id Python.Python.3.13 -e
winget install --id Docker.DockerDesktop -e
winget install --id Microsoft.VisualStudioCode -e
```

Opcional, solo para regenerar las dependencias fijadas de Python
([CONTRIBUTING](../CONTRIBUTING.md#dependencias-de-python)):

```powershell
winget install --id astral-sh.uv -e
```

Cierra y vuelve a abrir PowerShell para que se apliquen los cambios del `PATH`.

### Node.js 24 con fnm

El proyecto usa **Node.js 24 LTS** (archivo `.nvmrc`) y **pnpm 10** instalado por
**Corepack**. No instales Node con `winget install OpenJS.NodeJS.LTS`: ese paquete instala
la LTS más reciente (Node 26 en diciembre de 2026), que ya no incluye Corepack (ver
[ADR 0001](../decisions/0001-monorepo-pnpm-node-24.md)). `fnm` instala la versión del
proyecto sin permisos de administrador:

```powershell
# Activa fnm en cada sesión de PowerShell (añade la línea a tu perfil).
if (-not (Test-Path $PROFILE)) { New-Item -ItemType File -Path $PROFILE -Force | Out-Null }
Add-Content -Path $PROFILE -Value 'fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression'
. $PROFILE

fnm install 24
fnm default 24
node --version          # v24.x
corepack enable         # crea el comando pnpm
pnpm --version          # 10.x (Corepack descarga la versión fijada en package.json)
```

### Docker Desktop con WSL2

1. Instala WSL2 (PowerShell **como administrador**) y reinicia:

   ```powershell
   wsl --install
   ```

2. Abre Docker Desktop y comprueba en _Settings → General_ que está activado
   _Use the WSL 2 based engine_.
3. Comprueba que funciona:

   ```powershell
   docker version
   docker compose version
   ```

### Visual Studio Code

Al abrir la carpeta del repositorio, VS Code propone las extensiones recomendadas
(`.vscode/extensions.json`): ESLint, Prettier, Tailwind CSS, Vitest, Playwright, Python,
Pylance, Ruff, Docker, WSL y EditorConfig. Acepta la instalación.

## 3. Configurar Windows y Git

```powershell
# Permite ejecutar scripts locales (entorno virtual de Python, fnm y pnpm).
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned

# Rutas de más de 260 caracteres (node_modules profundos). Requiere administrador.
New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' `
  -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force

# Git: rutas largas e identidad.
git config --global core.longpaths true
git config --global user.name "Nombre Apellido"
git config --global user.email "correo@ejemplo.com"
```

Los finales de línea se controlan con `.gitattributes` (LF en todo el repositorio, CRLF
solo en `.ps1`, `.bat` y `.cmd`). No hace falta cambiar `core.autocrlf`.

## 4. Obtener el código y verificar el entorno

```powershell
cd $HOME\source          # o la carpeta que prefieras
git clone https://github.com/Alejgch5/ANATOMY-LAB-3D.git
cd ANATOMY-LAB-3D
Copy-Item .env.example .env
powershell -ExecutionPolicy Bypass -File .\scripts\verify-environment.ps1
```

El script **solo lee** información: no instala ni cambia nada. Muestra `OK`, `AVISO` o
`ERROR` para cada requisito (versión de Windows, RAM, disco, rutas largas, directiva de
ejecución, Git y su configuración, Node, pnpm, Python, uv, Docker, Compose, motor WSL2,
WSL, puertos, VS Code y `.env`) y explica cómo
corregir cada problema. Termina con código 1 si hay algún `ERROR`.

En Linux, macOS o WSL: `bash scripts/verify-environment.sh`.

> **Dónde guardar el repositorio.** En una carpeta de Windows (p. ej., `C:\Users\...`) todo
> funciona, pero Docker no recibe los eventos de cambio de archivos de NTFS: activa
> `VITE_USE_POLLING=true` en `.env` para que la web se recargue sola. Para un rendimiento
> mejor, clona el repositorio dentro de WSL (`\\wsl$\Ubuntu\home\...`) y ábrelo con la
> extensión WSL de VS Code; en ese caso no hace falta el sondeo.

## 5. Modo A: todo en Docker (recomendado)

Levanta PostgreSQL 17, Redis 7, la API Django, el worker y el planificador (beat) de Celery y
la web (Vite):

```powershell
docker compose up --build -d --wait
```

- `--wait` espera a que todos los servicios estén sanos. El primer arranque tarda más: la
  web instala sus dependencias dentro del contenedor.
- Las migraciones se aplican solas al arrancar el backend.
- El código se monta como volumen: los cambios se ven sin reconstruir (Django se recarga
  solo; el worker de Celery necesita `docker compose restart worker`).

> **Si también usas pnpm en el anfitrión** (pruebas, E2E o el editor), ejecuta `pnpm install`
> en el anfitrión **antes** del primer `docker compose up` de un clon nuevo. Si no, Docker crea
> las carpetas `node_modules` vacías como puntos de montaje (en Linux, de root), y un
> `pnpm install` posterior en el anfitrión las reemplaza: el contenedor web pierde sus
> dependencias y la página queda en blanco, con un 404 en `/@vite/client` en la consola del
> navegador. Ocurre lo mismo si borras `node_modules` con el stack en marcha. Se arregla con
> `docker compose restart web`. Comprobado en Linux con Docker Engine; no se ha comprobado en
> Docker Desktop ni en WSL ([detalles](../TESTING.md#primeras-ejecuciones-en-github)).

Crea un administrador (pide correo, nombre, apellidos y contraseña; recibe el rol
`SYSTEM_ADMIN`):

```powershell
docker compose exec backend python manage.py createsuperuser
```

Para trabajar con contenido de ejemplo, crea la red **ficticia** de desarrollo: 12
estructuras con sus fichas por tipo (trayecto del nervio, acción de los músculos, detalles de
la articulación, accidentes...), 20 relaciones y un activo 3D con el modelo geométrico ficticio
en dos niveles de detalle y 20 nodos mapeados. El comando también crea tres cuentas de prueba
—dos editores y un administrador del sistema— y muestra sus contraseñas:

```powershell
docker compose exec backend python manage.py seed_fictitious_content
```

**Si ya tenías los datos ficticios de la Fase 3**, recréalos: la Fase 4 añadió estructuras y
relaciones, y regeneró el modelo (cambian sus sumas SHA-256, así que el visor rechazaría el
archivo nuevo con los datos antiguos):

```powershell
docker compose exec backend python manage.py seed_fictitious_content --reset
```

### Institución ficticia (plataforma universitaria, Fase 8)

Después de los datos ficticios, `seed_fictitious_institution` crea «[FICTICIO] Universidad de
Ejemplo» con un curso activo (código `ANATEJEM`), dos grupos, dos módulos con actividades y una
evaluación del curso, y tres cuentas: `admin.universidad@example.com` (administración
institucional), `docente.universidad@example.com` (docente) y `estudiante.universidad@example.com`
(estudiante del grupo A). Muestra las contraseñas al crearlas; `--password` fija una para las
tres (la CI usa la de las pruebas) y `--reset` la recrea:

```powershell
docker compose exec backend python manage.py seed_fictitious_institution
```

La institución ficticia tiene una licencia Institution FICTICIA vigente, sin límite de plazas y
con Plus (Fase 9, ADR 0050); sin licencia vigente, una institución queda en solo lectura.
Como el resto de datos ficticios, solo funciona con `ANATOMY_ALLOW_FICTITIOUS_CONTENT` (nunca en
producción). `seed_fictitious_content --reset` borra antes las instituciones ficticias. Las
instituciones reales las crea un administrador del sistema en la administración de Django; el
resto (invitaciones, cursos, grupos) se hace desde la web (`/app/courses`). Los correos de las
invitaciones llegan, como los demás, a `apps/backend/tmp/emails`.

### Planes y pagos simulados (Fase 9)

En desarrollo el cobro está activado con el **proveedor simulado**
(`BILLING_PROVIDER=simulated`): `/plans` muestra los planes (sin precios) y «Hazte Plus» abre
`/billing/simulated/<id>`, una página que no cobra ni pide datos de pago, donde se elige el
resultado (pago correcto, rechazado o cancelado). El resultado se firma y se procesa como un
webhook real, así que el flujo es el de producción salvo la página del proveedor. «Mi plan»
está en `/app/subscription`.

La lección FICTICIA «capas» es del plan Plus: sin el plan se ve su muestra. Además de pagar,
Plus se obtiene:

- por concesión manual: en la administración de Django, «Suscripciones» → añadir, con el
  proveedor `manual` (sin fecha de fin o con ella);
- por la licencia de una institución con `includes_plus` (la institución ficticia tiene una
  vigente: sus miembros tienen Plus);
- por ser personal de la plataforma (administración del sistema, edición o revisión académica).

Variables (por defecto en desarrollo): `BILLING_ENABLED` (`True`), `BILLING_PROVIDER`
(`simulated`), `BILLING_SIMULATED_ALLOWED` (`True`), `BILLING_SIMULATED_WEBHOOK_SECRET` (un
valor de desarrollo, no secreto), `BILLING_SIMULATED_PERIOD_DAYS` (30),
`BILLING_CHECKOUT_TTL_MINUTES` (60) y `BILLING_GRACE_DAYS` (7). En producción el cobro está
desactivado por defecto y el simulado prohibido: no se cobra nada hasta elegir un proveedor
real (ADR 0049).

### Esqueleto real (BodyParts3D 4.0)

La primera entrega anatómica **real** (Fase 6): 147 estructuras del esqueleto, el modelo 3D con
tres niveles de detalle y sus 242 nodos. El comando publica por el flujo de cuatro ojos con dos
cuentas editoras distintas y, si la procedencia PRV-0002 aún está en evaluación, la aprueba un
administrador del sistema. En desarrollo sirven las cuentas que crea `seed_fictitious_content`:

```powershell
docker compose exec backend python manage.py import_bodyparts3d_skeleton --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

Es idempotente (una segunda ejecución no cambia nada). El contenido es real, con la revisión
académica **pendiente** y visible en la ficha. Los archivos GLB se sirven desde
`apps/web/dev-assets/bodyparts3d/esqueleto/v1/`. Detalle en
[apps/backend/apps/anatomy/data/bodyparts3d/README.md](../../apps/backend/apps/anatomy/data/bodyparts3d/README.md).

El cuerpo completo (todos los sistemas, ADR 0037) se importa después del esqueleto (reutiliza
sus estructuras) y tarda alrededor de un minuto:

```powershell
docker compose exec backend python manage.py import_bodyparts3d_body --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

La anatomía que BodyParts3D no tiene (nervios periféricos, músculos, vasos...) está en el cuerpo
de Z-Anatomy (CC BY-SA 4.0, uso académico; ADR 0038), que se importa después del cuerpo de
BodyParts3D (reutiliza sus estructuras) y tarda alrededor de un minuto:

```powershell
docker compose exec backend python manage.py import_z_anatomy --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

La anatomía femenina está en el cuerpo femenino del Human Reference Atlas (CC BY 4.0; ADR 0039),
que se importa después de Z-Anatomy (reutiliza estructuras de BodyParts3D y de Z-Anatomy) y tarda
menos de un minuto (su ficha de procedencia la aprueba un administrador del sistema):

```powershell
docker compose exec backend python manage.py import_hra --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

Las relaciones (articulaciones, origen, inserción, inervación, irrigación, ramas...) son de FMA
5.1.0 (ADR 0036). Se publican al final, con los nervios sin modelo 3D que necesita la
inervación (la ficha de procedencia de FMA, PRV-0005, la aprueba un administrador del sistema):

```powershell
docker compose exec backend python manage.py import_fma_relations --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

### Atlas

Abre <http://localhost:5173/atlas>: buscador, exploración por sistemas y regiones, fichas
completas en `/atlas/structures/<id>` y, desde cada ficha, «Ver en el modelo 3D», que abre el
visor con la estructura seleccionada (`?estructura=<id>`). El buscador de la cabecera está en
todas las páginas.

### Aprendizaje y biblioteca (Fase 5)

Con los datos ficticios hay dos lecciones, un recorrido y una disección guiada, todos
FICTICIOS:

- <http://localhost:5173/learning>: catálogo; cada actividad se lee entera sin 3D y «Empezar en
  el visor 3D» abre la guía (`/viewer/<id>?leccion=<slug>&paso=2`, o `?recorrido=` y
  `?diseccion=`).
- <http://localhost:5173/library>: glosario, imágenes y bibliografía citada.
- <http://localhost:5173/app/progress>: «Mi progreso» (con sesión).

Las actividades se editan en la administración, como el contenido anatómico
([guía editorial](../anatomy/EDITORIAL_GUIDE.md#10-actividades-de-aprendizaje)).

### Laboratorio de evaluación (Fase 6)

Con los datos ficticios hay dos evaluaciones publicadas sobre el modelo ficticio (una práctica
y un spotter cronometrado) y un caso clínico, todos FICTICIOS; con la anatomía real importada,
la práctica libre genera preguntas sobre ella:

- <http://localhost:5173/evaluations>: evaluaciones publicadas, casos clínicos y práctica libre
  (con sesión).
- <http://localhost:5173/learning/cases/ficticio-caso-nervio>: el caso clínico ficticio.
- <http://localhost:5173/evaluations/statistics>: resultados y estadísticas (con sesión).

Las evaluaciones se configuran en la administración
([guía editorial](../anatomy/EDITORIAL_GUIDE.md#11-evaluaciones)).

### App móvil (Fase 7)

La app ([apps/mobile](../../apps/mobile/README.md)) usa el mismo backend.

1. Con el stack en marcha, abre Metro:

   ```powershell
   pnpm --filter @anatomy-lab/mobile start
   ```

2. Abre la app con Expo Go (el teléfono en la misma red) o en un emulador de Android o un
   simulador de iOS.
   - La app toma la dirección del equipo de Metro: la API en el puerto 8000 y los modelos en el 5173.
   - En el emulador de Android, el equipo es `10.0.2.2`.
   - Para otras direcciones: `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_ASSET_URL`.
3. El backend de desarrollo admite `localhost`, `127.0.0.1` y `backend`. Para probar desde un
   teléfono o desde el emulador, añade su dirección a `DJANGO_ALLOWED_HOSTS` en `.env`, por
   ejemplo `DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,backend,10.0.2.2,192.168.1.20`.
4. Para una compilación nativa propia, `pnpm exec expo prebuild` (desde `apps/mobile`) genera
   `android/` e `ios/`. iOS necesita macOS y Xcode.

Las pruebas de la app (`pnpm --filter @anatomy-lab/mobile test`) no necesitan el stack. Las de
Android e iOS corren en la CI ([ADR 0044](../decisions/0044-pruebas-de-la-app-en-android-e-ios.md)).

### Correos en desarrollo

En desarrollo no se envían correos: Django guarda cada uno como archivo en
`apps/backend/tmp/emails/` (carpeta ignorada por Git), que el contenedor monta desde el
repositorio. Para seguir un enlace de verificación o de restablecimiento, abre el último
archivo y copia la dirección (`http://localhost:5173/verify-email?token=...` o
`/reset-password?token=...`):

```powershell
Get-ChildItem apps/backend/tmp/emails | Sort-Object LastWriteTime | Select-Object -Last 1 | Get-Content
```

Los correos los envía el worker de Celery: si no aparecen, revisa
`docker compose logs -f worker`. Como máximo se envía uno de cada tipo por cuenta y minuto.
Las peticiones de cuenta (registro, inicio de sesión y enlaces) admiten 30 por minuto en
desarrollo y 10 en producción.

### Visor 3D

Con los datos ficticios creados, abre <http://localhost:5173/viewer> y elige el modelo. La
web sirve el modelo ficticio en `/dev-assets/` (solo en desarrollo) y los decodificadores en
`/decoders/`. En desarrollo, `ANATOMY_ASSETS_BASE_URL` vale `/dev-assets` por defecto.

- **Si tu `.env` es anterior a la Fase 3** y tiene `ANATOMY_ASSETS_BASE_URL=` vacío, se usa
  igualmente `/dev-assets`. Si pusiste otro valor, cámbialo a `/dev-assets` o los archivos del
  modelo no se encontrarán.
- Para fijar la calidad gráfica, añade `?calidad=baja`, `?calidad=media` o `?calidad=alta` a la
  dirección del visor.
- Para regenerar el modelo ficticio (solo si cambias el generador):

  ```powershell
  pnpm --filter @anatomy-lab/asset-tools generate:fictitious
  ```

  Después, recrea los datos con `seed_fictitious_content --reset`: el comando lee el tamaño
  y la suma SHA-256 nuevos.

La administración editorial está en <http://localhost:8000/admin/>: entran las cuentas con
el rol ANATOMY_EDITOR o SYSTEM_ADMIN ([guía editorial](../anatomy/EDITORIAL_GUIDE.md)).

Abre <http://localhost:5173>. Para detener el entorno:

```powershell
docker compose down
```

`docker compose down -v` borra además los volúmenes, **incluida la base de datos local**.

## 6. Modo B: híbrido (servicios en Docker, código nativo)

Útil para depurar con VS Code. PostgreSQL y Redis siguen en Docker; Django, Celery y Vite
se ejecutan en Windows y leen el mismo `.env` (con `localhost`).

```powershell
# 1) Servicios
docker compose up -d --wait db redis

# 2) Backend (terminal 1)
cd apps\backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements\dev.txt
python manage.py migrate
python manage.py runserver
```

```powershell
# 3) Worker de Celery (terminal 2). En Windows se usa el pool "solo".
#    Las tareas periódicas necesitan además `celery -A config beat` en otra terminal.
cd apps\backend
.\.venv\Scripts\Activate.ps1
celery -A config worker --loglevel=INFO --pool=solo
```

```powershell
# 4) Web (terminal 3, desde la raíz del repositorio)
pnpm install
pnpm dev:web
```

El servidor de Vite reenvía `/api` a `API_PROXY_TARGET` (por defecto
`http://localhost:8000`), así que el navegador siempre habla con `http://localhost:5173`.

## 7. Comandos habituales

| Tarea                                 | Comando                                                                                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comprobación completa del frontend    | `pnpm verify` (formato, lint, tipos, pruebas y build)                                                                                                      |
| Pruebas de la web                     | `pnpm --filter @anatomy-lab/web test`                                                                                                                      |
| Cobertura de la web                   | `pnpm --filter @anatomy-lab/web test:coverage`                                                                                                             |
| Pruebas del backend (Docker)          | `docker compose exec backend pytest`                                                                                                                       |
| Pruebas del backend (nativo)          | `cd apps\backend; pytest` (con `db` y `redis` en marcha)                                                                                                   |
| Lint del backend                      | `ruff check .` y `ruff format --check .` en `apps/backend`                                                                                                 |
| Comprobaciones de Django              | `python manage.py check --fail-level WARNING`                                                                                                              |
| Migraciones pendientes                | `python manage.py makemigrations --check --dry-run`                                                                                                        |
| Regenerar el contrato OpenAPI y tipos | Ver [API_SPECIFICATION](../API_SPECIFICATION.md#regenerar-el-contrato)                                                                                     |
| Pruebas E2E (con el stack levantado)  | `pnpm --filter @anatomy-lab/e2e browsers:install` (una vez) y `pnpm e2e`                                                                                   |
| Registros de un servicio              | `docker compose logs -f backend` (o `web`, `worker`, `db`, `redis`)                                                                                        |
| Consola de Django                     | `docker compose exec backend python manage.py shell`                                                                                                       |
| Consola de PostgreSQL                 | `docker compose exec db psql -U anatomy_lab -d anatomy_lab`                                                                                                |
| Comprobar Celery                      | `docker compose exec worker celery -A config inspect ping`                                                                                                 |
| Datos ficticios de desarrollo         | `docker compose exec backend python manage.py seed_fictitious_content` (`--reset` para recrearlos)                                                         |
| Institución ficticia (Fase 8)         | `docker compose exec backend python manage.py seed_fictitious_institution` (`--reset`, `--password`)                                                       |
| Pruebas del núcleo del visor 3D       | `pnpm --filter @anatomy-lab/viewer-core test` (`test:coverage` con umbral)                                                                                 |
| Modelo ficticio y herramientas 3D     | `pnpm --filter @anatomy-lab/asset-tools test` / `generate:fictitious` / `inspect <archivo.glb>`                                                            |
| Registros del planificador            | `docker compose logs -f beat`                                                                                                                              |
| Latido del planificador (Fase 10)     | <http://localhost:8000/api/v1/health/scheduler/> (`200` si `beat` y un worker funcionan)                                                                   |
| Presupuesto de tamaño de la web       | `pnpm --filter @anatomy-lab/web build` y `pnpm --filter @anatomy-lab/web size`                                                                             |
| Imágenes de producción (Fase 10)      | `docker build --target production -f infrastructure/docker/<backend o web>/Dockerfile ...` ([DEPLOYMENT](../DEPLOYMENT.md#forma-a-un-servidor-con-docker)) |
| Web de producción con su CSP          | Ver «Web de producción con su CSP» en [TESTING](../TESTING.md#cómo-ejecutarlas)                                                                            |

## 8. Direcciones y servicios

| Servicio                 | Dirección                                          | Notas                                                                                        |
| ------------------------ | -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Web                      | <http://localhost:5173>                            | React + Vite con recarga en caliente                                                         |
| Estado del sistema       | <http://localhost:5173/status>                     | Consulta `/api/v1/health/`                                                                   |
| API                      | <http://localhost:8000/api/v1/>                    | También accesible a través de la web (`/api`)                                                |
| Documentación API        | <http://localhost:8000/api/v1/docs/>               | Swagger UI (solo con `API_DOCS_ENABLED=true`)                                                |
| Esquema OpenAPI          | <http://localhost:8000/api/v1/schema/>             | Ídem                                                                                         |
| Administración editorial | <http://localhost:8000/admin/>                     | Por roles (ANATOMY_EDITOR, SYSTEM_ADMIN); ruta configurable con `DJANGO_ADMIN_URL`           |
| API anatómica            | <http://localhost:5173/api/v1/anatomy/structures/> | Lectura pública del contenido publicado                                                      |
| Visor 3D                 | <http://localhost:5173/viewer>                     | `seed_fictitious_content` (modelo ficticio) e `import_bodyparts3d_skeleton` (esqueleto real) |
| Aprendizaje              | <http://localhost:5173/learning>                   | Requiere `seed_fictitious_content`; actividades ficticias                                    |
| Evaluaciones             | <http://localhost:5173/evaluations>                | Evaluaciones y caso ficticios; práctica libre con sesión                                     |
| Biblioteca               | <http://localhost:5173/library>                    | Glosario, imágenes y bibliografía citada                                                     |
| Correos de desarrollo    | `apps/backend/tmp/emails/`                         | Un archivo por envío (verificación y restablecimiento)                                       |
| PostgreSQL               | `localhost:5432`                                   | Usuario y base `anatomy_lab` (solo desarrollo)                                               |
| Redis                    | `localhost:6379`                                   | DB 0 caché, DB 1 Celery, DB 15 pruebas                                                       |

Los puertos publicados se cambian en `.env` (`POSTGRES_HOST_PORT`, `REDIS_HOST_PORT`,
`BACKEND_HOST_PORT`, `WEB_HOST_PORT`).

## 9. Solución de problemas

| Síntoma                                                        | Causa probable                                           | Solución                                                                                                                                                          |
| -------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `port is already allocated` al levantar Docker                 | PostgreSQL, Redis u otro servicio local ya usa el puerto | Busca el proceso con `Get-NetTCPConnection -LocalPort 5432 -State Listen` y detenlo, o cambia `POSTGRES_HOST_PORT` (y `POSTGRES_PORT` en modo híbrido) en `.env`. |
| `la ejecución de scripts está deshabilitada en este sistema`   | Directiva de ejecución restrictiva                       | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`                                                                                                             |
| La web no se recarga al guardar (Docker)                       | NTFS no propaga eventos de archivos a los contenedores   | `VITE_USE_POLLING=true` en `.env` y `docker compose up -d web`                                                                                                    |
| El worker de Celery se cuelga en Windows                       | El pool por defecto (prefork) no funciona en Windows     | Arráncalo con `--pool=solo` (modo híbrido)                                                                                                                        |
| `/bin/sh^M: bad interpreter`                                   | Archivos con CRLF dentro de un contenedor                | `.gitattributes` fuerza LF; si el clon es anterior: `git add --renormalize .` o vuelve a clonar                                                                   |
| `Filename too long` al clonar o instalar                       | Rutas de más de 260 caracteres                           | Activa `LongPathsEnabled` y `git config --global core.longpaths true`                                                                                             |
| `python` abre Microsoft Store                                  | Alias de ejecución de aplicaciones                       | Usa `py -3.13` o desactiva los alias en _Configuración → Aplicaciones → Configuración avanzada de aplicaciones → Alias de ejecución de aplicaciones_              |
| `error during connect ... dockerDesktopLinuxEngine`            | Docker Desktop no está en marcha                         | Abre Docker Desktop y espera a que indique _Engine running_                                                                                                       |
| `corepack: command not found`                                  | Node 25 o superior (sin Corepack)                        | Usa Node 24 con fnm (sección 2)                                                                                                                                   |
| `corepack enable` falla con `EPERM`                            | Node instalado en `Program Files`                        | Usa fnm (sin administrador) o abre PowerShell como administrador una vez                                                                                          |
| Página en blanco y 404 en `/@vite/client` (consola)            | Volúmenes de `node_modules` desmontados (sección 5)      | `docker compose restart web`; en un clon nuevo, `pnpm install` en el anfitrión antes del primer `docker compose up`                                               |
| `web` no llega a _healthy_ en el primer arranque               | La instalación de dependencias tarda                     | Mira `docker compose logs -f web` y repite `docker compose up -d --wait`                                                                                          |
| `could not connect to server` en modo híbrido                  | `db` no está en marcha o el puerto no coincide           | `docker compose up -d --wait db redis` y revisa `POSTGRES_PORT` en `.env`                                                                                         |
| «Todavía no hay modelos 3D publicados» en `/viewer`            | Faltan los datos ficticios                               | `docker compose exec backend python manage.py seed_fictitious_content`                                                                                            |
| El visor indica «El servidor no entregó el archivo del modelo» | `ANATOMY_ASSETS_BASE_URL` no apunta a `/dev-assets`      | Pon `ANATOMY_ASSETS_BASE_URL=/dev-assets` en `.env` (o déjalo vacío) y reinicia el backend                                                                        |
| «Tu navegador o tu dispositivo no admite WebGL»                | WebGL desactivado o aceleración por hardware apagada     | Activa la aceleración por hardware del navegador o actualiza los controladores de la GPU                                                                          |
| El visor no responde tras cambiar de pestaña mucho tiempo      | El navegador liberó el contexto WebGL                    | El visor lo indica y el navegador intenta restaurarlo; si no vuelve, recarga la página                                                                            |
