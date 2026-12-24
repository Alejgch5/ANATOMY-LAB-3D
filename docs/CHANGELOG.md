# Registro de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[versionado semántico](https://semver.org/lang/es/). La versión del contrato de la API
(hoy `1.10.0`) se versiona por separado ([API_SPECIFICATION](API_SPECIFICATION.md)).

## [Sin publicar]

### Fase 10: producción

Producto preparado para el lanzamiento: imágenes de producción, seguridad, rendimiento,
monitorización, copias de seguridad y documentación final. Contrato de la API 1.10.0,
compatible ([informe de la Fase 10](reports/PHASE_10_REPORT.md)). **No se ha desplegado nada**:
los proveedores, el dominio y los secretos los decide y crea el responsable.

#### Añadido

- **Edición estática de la web, sin servidor** ([ADR 0056](decisions/0056-edicion-estatica.md),
  [DEMO](DEMO.md#edición-estática-sin-servidor)), en <https://alejgch5.github.io/ANATOMY-LAB-3D/>
  (GitHub Pages, rama `gh-pages`, que actualiza `infrastructure/static-edition/publish-gh-pages.sh`)
  y en una página de claude.ai. La orden
  `export_static_edition` exporta el contenido público con las vistas reales de la API, y
  `vite build --mode static` compila la misma web. Esa web responde a sus peticiones a `/api/v1`
  con esos datos, con los mismos filtros, paginación y errores, y una búsqueda que porta `pg_trgm`
  (723 de 724 consultas idénticas al backend; la otra, solo un empate). Las cuentas, el progreso,
  los cursos, las evaluaciones y los pagos avisan de que necesitan el servidor.
- Visor 3D: si la página no puede compilar WebAssembly (una CSP sin `'wasm-unsafe-eval'`), Draco
  usa su decodificador en JavaScript.
- **Demostración pública** ([ADR 0055](decisions/0055-demostracion-publica.md),
  [DEMO](DEMO.md)): `infrastructure/demo/install.sh` la instala en un servidor Ubuntu con un solo
  comando (Docker, secretos generados en el servidor, imágenes de producción, Caddy con HTTPS
  automático en `<ip>.sslip.io`, anatomía real y ejemplos FICTICIOS, cuentas de demostración e
  instantánea), con `update.sh` y el reinicio nocturno `reset.sh`. Ajustes `config.settings.demo`
  (producción con los ejemplos, el pago simulado y sin correos) y la orden `setup_demo`. La CI lo
  prueba en cada envío (trabajo «Demostración pública»).
- `shellcheck` de todos los scripts de shell en el trabajo «Seguridad» de la CI.
- **Imágenes de producción** ([ADR 0052](decisions/0052-imagenes-de-produccion.md)): backend con
  Gunicorn y WhiteNoise (uid 10001, salud HTTP con `manage.py healthcheck --http`) y web con
  Nginx sin privilegios (SPA, caché por tipo de archivo, `.glb` y `.wasm` con su tipo, proxy a
  la API con `X-Request-ID` y cabeceras de seguridad con una **CSP estricta**).
- **Compose de producción** para un servidor con Docker (`infrastructure/production/`): web,
  backend, worker, `beat`, migraciones como paso de publicación y, con el perfil `autonomo`,
  PostgreSQL y Redis; con su `.env.example` y la prueba de humo `smoke-test.sh`
  ([ADR 0051](decisions/0051-produccion-topologia-y-proveedores.md)).
- **Observabilidad** ([ADR 0053](decisions/0053-observabilidad.md)): registros JSON con
  `request_id` (Django, Celery, Gunicorn y Nginx), cabecera `X-Request-ID`,
  `GET /api/v1/health/live/`, `GET /api/v1/health/scheduler/` con la tarea `core.heartbeat` y
  seguimiento de errores opcional con Sentry (`SENTRY_DSN`) sin datos personales.
- **Copias de seguridad** ([ADR 0054](decisions/0054-copias-de-seguridad-y-restauracion.md)):
  `scripts/backup/` (copia cifrada con age y subida opcional a otra cuenta S3, restauración solo
  en una base de datos vacía y comparación de recuentos).
- **CI**: trabajo «Producción» (imágenes, compose, migraciones, prueba de humo, latido y
  `check --deploy`), trabajo «Seguridad» (gitleaks en todo el historial, pip-audit y
  `pnpm audit`), E2E sobre la web de producción con la CSP vigilada (`E2E_FAIL_ON_CSP=1`),
  copia y restauración en cada envío y presupuesto de tamaño de la web.
- **Rendimiento**: presupuesto de consultas SQL de los endpoints principales
  (`tests/core/test_query_budget.py`), `pnpm --filter @anatomy-lab/web size` y la prueba de
  carga `scripts/perf/load_test.py`, con sus líneas base en [TESTING](TESTING.md#rendimiento).
- `robots.txt` de la web.
- Documentación: [DEPLOYMENT](DEPLOYMENT.md) reescrito como guía de despliegue y el
  [manual de operación](OPERATIONS.md).

#### Cambiado

- La web solo renueva la sesión al arrancar si existe el **indicador** `alab_has_session` (sin
  secreto) que el backend pone junto a la cookie del refresh token: una visita anónima ya no
  produce un `401`. Quien tuviera una sesión abierta antes de esta versión tiene que volver a
  entrar una vez.
- El script que aplica el tema antes de pintar pasa de `index.html` a `/theme-init.js` (la CSP
  no admite scripts en línea).
- `DJANGO_ADMIN_URL` vacía equivale a `admin/`: la administración nunca se monta en la raíz. Y
  producción exige que cuelgue de `admin/` (p. ej., `admin/gestion-xxxxxxxx/`): la web solo
  reenvía `/api/`, `/admin/` y `/static/` al backend, así que fuera de ahí era inaccesible.
- La prueba de humo de producción admite una URL HTTPS detrás de un proxy con TLS propio y la
  ruta de la administración (`ADMIN_PATH`); dos comprobaciones con `grep -q` en tubería dejan de
  depender de una carrera con `pipefail`.
- Producción calla el aviso W021 de `check --deploy` solo mientras la precarga HSTS esté
  desactivada, para que cualquier otro aviso haga fallar la comprobación.
- La página de planes reserva el sitio de las tarjetas mientras cargan (sin saltos).
- App móvil: «Cerrar sesión» pide confirmación y la cuenta reserva el sitio del plan mientras
  llega o no hay conexión, para que un toque equivocado no cierre la sesión (petición del
  responsable del 22-12-2026, tras el hallazgo 14 del informe de la Fase 10).
- `sentry-sdk` 3.1 y `whitenoise` 6.12 en las dependencias del backend.

### Fase 9: modelo de negocio

Free, Plus, Institution, suscripciones, pagos y permisos premium. Contrato de la API 1.9.0,
compatible ([informe de la Fase 9](reports/PHASE_9_REPORT.md)).

#### Añadido

- **Planes y permisos premium** ([ADR 0048](decisions/0048-planes-y-permisos-premium.md)):
  catálogo Free, Plus e Institution sin precios; «Mi plan» con su origen (suscripción,
  concesión manual, licencia institucional o personal de la plataforma) y una sola fuente de
  verdad en el backend (`apps/subscriptions/entitlements.py`).
- **Suscripciones y pagos** ([ADR 0049](decisions/0049-suscripciones-y-pagos.md)): app
  `subscriptions` con clientes, suscripciones, sesiones de pago y eventos del proveedor;
  proveedor por adaptador con webhooks firmados (HMAC-SHA256) e idempotentes; cancelación al
  final del periodo, gracia de 7 días tras un cobro fallido y tarea periódica
  `subscriptions.expire`. **Proveedor simulado** solo para desarrollo y pruebas. Sin datos de
  tarjetas.
- **Licencias institucionales** ([ADR 0050](decisions/0050-licencias-institucionales.md)):
  fechas, plazas de estudiantes y docentes, Plus para los miembros y suspensión; sin licencia
  vigente, la institución queda en solo lectura (`license_required`) y sin plazas, `seats_exhausted`;
  informe agregado `GET /institutions/{id}/report.csv`.
- **Web**: `/plans` (sin precios), «Mi plan» (`/app/subscription`), la página del pago simulado,
  avisos Plus en el catálogo, las actividades y las estadísticas, y la licencia con el informe
  en la administración institucional.
- **App móvil**: el plan en «Cuenta» y los avisos Plus en las actividades y los casos, sin
  compras dentro de la app.
- Datos FICTICIOS: la lección «capas» es del plan Plus y la institución ficticia tiene una
  licencia vigente con Plus.
- Pruebas: 50 del backend, 18 de la web, 5 de la app, la E2E `billing.spec.ts` (Free → Plus con
  el pago simulado) y la auditoría de accesibilidad de las páginas nuevas.

#### Cambiado

- `learning`: campo `access` (`FREE` o `PLUS`) en las actividades y su instantánea publicada;
  `locked` en las respuestas. Sin Plus, el progreso y los casos de una actividad Plus responden
  `403 plus_required` y la sincronización los rechaza con ese motivo.
- `assessments`: las estadísticas avanzadas (por sistema, por región y errores frecuentes) son
  de Plus (`advanced_locked`).
- `institutions`: `licensed` y `license` en la institución y `licensed` en el curso; crear y
  avanzar exigen una licencia vigente.
- La web y la app piden las actividades con la sesión, cuando ya se sabe quién mira, y las
  guardan por persona: la respuesta depende del plan.
- Producción se niega a arrancar con el proveedor simulado o con el cobro activado sin un
  proveedor real.

#### Corregido

- **App móvil**: las peticiones del cliente con sesión fallaban en el dispositivo como si no
  hubiera conexión. Con Expo SDK 58, el `fetch` global es el de `expo/fetch`, cuyas respuestas
  no son instancias de `Response`, y openapi-fetch rechazaba el middleware que las devolvía. El
  token y la renovación tras un 401 van ahora en el `fetch` del cliente.
- Pagos: volver a pagar justo al terminar el periodo, entregas simultáneas del mismo evento y
  altas simultáneas con plazas limitadas.

### Fase 8: plataforma universitaria

Instituciones, docentes, grupos, cursos y evaluaciones institucionales. Contrato de la API
1.8.0, compatible ([informe de la Fase 8](reports/PHASE_8_REPORT.md)).

#### Añadido

- **Instituciones** ([ADR 0045](decisions/0045-instituciones-membresias-e-invitaciones.md)):
  las crea la administración del sistema; membresías por rol (estudiante, docente y
  administración institucional) e invitaciones por correo que se aceptan con la sesión del
  correo invitado, ya verificado. Dominios de correo opcionales.
- **Cursos** ([ADR 0046](decisions/0046-cursos-grupos-y-evaluaciones-institucionales.md)):
  borrador, activo o archivado; código de 8 caracteres para entrar; profesorado; grupos dentro
  del curso; módulos ordenados con actividades publicadas o evaluaciones del curso (ventana,
  intentos, grupos, resultados al cerrar el plazo).
- **Calificaciones** por estudiante y elemento, sin nota final ponderada, con exportación CSV;
  estadísticas del curso (por elemento, tipo de pregunta, sistema, región y errores) y
  estadísticas institucionales agregadas.
- **Datos de estudiantes minimizados**
  ([ADR 0047](decisions/0047-datos-de-estudiantes-en-las-instituciones.md)): el profesorado solo
  ve el trabajo de su curso y la administración, cifras agregadas. La política legal queda
  pendiente del responsable.
- **Web**: «Mis cursos», invitaciones, vista del estudiante, panel docente con pestañas y
  administración institucional; componentes accesibles de pestañas y de confirmación.
- `seed_fictitious_institution`: «[FICTICIO] Universidad de Ejemplo» con un curso de ejemplo
  (código `ANATEJEM`) y tres cuentas de desarrollo.
- Pruebas: 61 del backend, 31 de la web, la E2E `university.spec.ts` y la auditoría de
  accesibilidad de las páginas nuevas.

#### Cambiado

- `assessments`: alcance (`PUBLIC` o `COURSE`), resultados ocultos hasta una hora
  (`results_available_at`) con el dominio de las estructuras aplazado (tarea
  `assessments.release-results`) y el curso de la evaluación en cada intento (`course`).
- El esquema OpenAPI describe como paginada la lista de miembros, como ya respondía.
- La insignia de desarrollo y el panel mencionan la Fase 8 y «Mis cursos».

#### Corregido

- La fábrica de intentos de prueba compartida no tenía `results_available_at` y rompía la
  comprobación de tipos del frontend en la CI.

### Fase 7: aplicación móvil

Aplicación Android e iOS con Expo SDK 58 y React Native 0.88 (`apps/mobile`). Contrato de la
API 1.7.0, compatible. Fase completada: los 8 flujos de Maestro pasan en el emulador de Android
y en el simulador de iOS ([informe de la Fase 7](reports/PHASE_7_REPORT.md)).

#### Añadido

- **Visor 3D móvil** ([ADR 0041](decisions/0041-visor-movil-en-webview-con-viewer-core.md)).
  El núcleo de la web en una WebView (`packages/viewer-bridge`): una página HTML con three.js
  y el decodificador Draco incluidos, cargada desde el dispositivo.
  - Protocolo tipado de comandos y eventos, validado en los dos lados.
  - La app descarga y comprueba los modelos; la página solo lee archivos locales.
  - Toques con tolerancia táctil, selección, aislamiento, capas, vistas y escenas de los
    pasos (con aviso de lo que falta en el modelo).
- **Sesión de la app nativa** ([ADR 0042](decisions/0042-sesion-en-la-app-nativa.md)).
  - `/api/v1/auth/native/{register,login,refresh,logout}/`, con el refresh token en el cuerpo.
  - La app lo guarda en el llavero del dispositivo (`expo-secure-store`, solo en ese
    dispositivo). El access token vive solo en memoria.
  - Renovación única y modo sin conexión con el usuario guardado.
- **Contenido sin conexión** ([ADR 0043](decisions/0043-contenido-sin-conexion-y-sincronizacion.md)).
  - `/api/v1/offline/packs/`: un paquete por modelo 3D con fichas, relaciones, catálogos y
    actividades, y versión de contenido por SHA-256 (ETag y gzip).
  - Pantalla Descargas: descarga comprobada con SHA-256, actualización solo de lo que cambió,
    espacio ocupado y libre, borrado y caché del visor.
  - Atlas, fichas, visor y actividades funcionan sin conexión con lo descargado.
- **Sincronización del progreso** (`POST /api/v1/progress/sync/`): eventos con identificador de
  la app, idempotentes, aplicados con su fecha y con el resultado de cada uno (aplicado,
  repetido o rechazado con su motivo).
  - Cola local por usuario, que nunca se envía con la sesión de otra persona.
  - Se envía al registrar un paso, al abrir la sesión, al recuperar la conexión y al volver a la
    app.
- **App**:
  - Pestañas: atlas con búsqueda, sistemas y regiones; modelos 3D; aprender; progreso; cuenta.
  - Fichas por tipo.
  - Actividades guiadas con el visor.
  - Evaluaciones publicadas, casos clínicos y práctica libre: opción múltiple, identificación
    tocando el modelo y spotter con estaciones cronometradas.
  - Progreso, ajustes (idioma, tema y detalle de los modelos) y créditos, en español e inglés.
- **Dominio compartido** (`packages/anatomy-domain`): la ficha por tipo, el vocabulario del
  atlas, las ayudas de las evaluaciones y los datos FICTICIOS de prueba, que usan la web y la
  app.
- **Pruebas en Android e iOS** ([ADR 0044](decisions/0044-pruebas-de-la-app-en-android-e-ios.md)):
  - flujo de CI con el emulador de Android y el simulador de iOS;
  - flujos táctiles de Maestro;
  - memoria con el visor abierto;
  - recorrido sin servidor y reconexión.

#### Cambiado

- El núcleo del visor acepta una tolerancia de clic por tipo de puntero (10 px en táctil) y un
  `LoadingManager` en el analizador glTF.
- La CI principal prueba el dominio compartido, el puente del visor y la app (Jest) y empaqueta
  la app para Android e iOS.

#### Corregido

Errores que encontraron las pruebas en el emulador y el simulador:

- Una actividad guiada empezada se reiniciaba en bucle cuando su progreso se volvía a pedir
  tras una sincronización (cada montaje guardaba el paso y sincronizaba otra vez). Ahora solo la
  primera carga muestra el indicador; hay una prueba de regresión con el cliente de consultas de
  la app.
- El paso de la actividad va en la dirección: si la pantalla se vuelve a montar, sigue en él.
- Si el sistema cierra el proceso de la WebView del visor, se monta una nueva (en Android, la
  anterior no se puede recargar).
- El último campo de los formularios de sesión envía el formulario con la tecla Intro.

### Fase 6: anatomía real y laboratorio de evaluación

Fase 6, anatomía real y laboratorio de evaluación (decisiones del responsable del 13-12-2026,
del 15-12-2026 y del 16-12-2026: FMA como fuente de las relaciones, toda la anatomía en esta
fase y la anatomía femenina con el Human Reference Atlas). Contrato de la API 1.6.0,
compatible. La anatomía disponible en las fuentes verificadas está completa y el entregable de
la fase, el laboratorio de evaluación, también ([informe de la Fase 6](reports/PHASE_6_REPORT.md)).

### Añadido

- **Laboratorio de evaluación** (ADR 0040; app `assessments`, `/evaluations`): preguntas que se
  generan desde la anatomía publicada (sistema y región de una estructura, relaciones de FMA,
  identificación con un clic en el modelo 3D y spotter con la estructura resaltada y el nombre
  escrito), con distractores que no pueden ser respuestas correctas ni sus parientes y, en las
  relaciones, de otra región. Evaluaciones que configura el equipo editorial en la
  administración y práctica libre; intentos congelados con la semilla del sorteo; corrección en
  el servidor (la clave no sale de él); práctica con retroalimentación inmediata y examen con
  plazo y tiempo por estación aplicados por el servidor; retroalimentación con la explicación,
  las fichas y las fuentes; resultados y estadísticas por tipo, sistema y región, errores
  frecuentes e historial (`/evaluations/statistics`). Visor del examen sin nombres ni etiquetas.
- **Estructuras dominadas:** tres respuestas correctas seguidas sobre una estructura la dejan
  «dominada»; un fallo la devuelve a su nivel anterior. Aparece en «Mi progreso».
- **Casos clínicos** (ADR 0040): un tipo de actividad más (`CASE`, `clinical_cases` y
  `clinical_questions`) con flujo editorial y revisión académica; la API pública no muestra sus
  respuestas, que se revelan al resolverlo en el laboratorio. Por ahora solo hay uno FICTICIO
  de desarrollo.
- Dos evaluaciones y un caso clínico FICTICIOS en `seed_fictitious_content`, y E2E del
  laboratorio (spotter cronometrado, práctica con anatomía real, estadísticas y caso clínico).

- **Esqueleto humano real de BodyParts3D 4.0** (CC BY 4.0; ADR 0033): pipeline OBJ → GLB
  determinista con 242 nodos y tres niveles de detalle con Draco; 147 estructuras reales
  publicadas por el flujo de cuatro ojos con `import_bodyparts3d_skeleton` (nombres, forma,
  regiones, sistemas, FMA y citas verificables), activo aprobado y mapeo verificado con
  lateralidad. Revisión académica pendiente y visible.
- **Revisión académica progresiva** (ADR 0032): rol `ACADEMIC_REVIEWER` con perfil y titulación,
  historial inmutable por versión, decisiones (aprobar, devolver con observaciones y
  correcciones, observar), independencia respecto a quien preparó la versión, formulario e
  historial en la administración y estado `academic_review` en la API y la web.
- **Relaciones de FMA 5.1.0** (CC BY 4.0, PRV-0005; ADR 0036): extractor reproducible desde el
  OWL oficial (`extract_fma_relations`, solo tras comprobar su SHA-256) e importación por el
  flujo de cuatro ojos (`import_fma_relations`), con las aserciones de FMA en cada cita. Primeras
  relaciones: las articulaciones del esqueleto (173 con el cuerpo completo), visibles en la ficha
  («Articulaciones») y en el visor.
- **Cuerpo humano completo de BodyParts3D 4.0** (ADR 0037): 2229 mallas en un activo con
  capas (piel, músculos, tendones, fascias, ligamentos, huesos, arterias, venas, nervios, órganos
  y linfáticos) y 897 estructuras nuevas (músculos, vasos, sistema nervioso central, vísceras,
  órganos de los sentidos y piel), curadas de forma reproducible (`curate_bodyparts3d_body`) y
  publicadas por el flujo de cuatro ojos (`import_bodyparts3d_body`), con su revisión académica
  pendiente.
- **Relaciones de FMA en todo el cuerpo:** 1366 relaciones (articulaciones, origen, inserción,
  uniones, inervación, irrigación, ramas, drenaje venoso y continuidad), también entre las
  estructuras de Z-Anatomy y del Human Reference Atlas, y 59 nervios con nombre que siguen sin
  modelo 3D; la ficha muestra las
  uniones y la inervación que FMA no precisa.
- **Cuerpo humano de Z-Anatomy** (CC BY-SA 4.0, uso académico; ADR 0038): un segundo modelo
  completo con la anatomía que BodyParts3D 4.0 no tiene (nervios periféricos y sus ramos, plexos,
  músculos como el dorsal ancho, el recto del abdomen, el masetero o el temporal, arterias, venas,
  ligamentos y nódulos linfáticos): 2583 nodos, 997 estructuras nuevas con nombres de la TA2 de
  Z-Anatomy y las 495 de BodyParts3D mapeadas también a él. Exportación con Blender
  (`blender/export_z_anatomy.py`), `curate_z_anatomy`, `generate:zanatomy` e `import_z_anatomy`,
  por el flujo de cuatro ojos y con la revisión académica pendiente.
- **Cuerpo femenino del Human Reference Atlas** (CC BY 4.0; ADR 0039): un tercer modelo, el
  cuerpo de la mujer del Visible Human, con el aparato reproductor femenino (útero y sus partes,
  ovarios, tubas uterinas, vagina, ligamentos del útero y del ovario), la mama, los vasos
  uterinos, el encéfalo (atlas de Allen), la médula espinal por segmentos, las vísceras, la
  columna, la pelvis y las rodillas: 832 nodos mapeados a 523 estructuras (315 nuevas y 208 de
  BodyParts3D y Z-Anatomy) y 95 mallas de contexto sin identidad. Correspondencia por el
  crosswalk del HRA, Uberon (copia del HRA) y FMA 5.1.0, con seis correcciones documentadas del
  crosswalk y el lado por la posición; `curate_hra`, `generate:hra` e `import_hra`, por el flujo
  de cuatro ojos y con la revisión académica pendiente.
- **Visor:** al pulsar un hueso par, el panel indica el lado pulsado.
- **Correo con Resend** (ADR 0034): adaptador desacoplado `apps.core.mail.ResendEmailBackend`
  (clave por entorno) y verificación del correo obligatoria al abrir el registro
  (`ACCOUNTS_REQUIRE_VERIFIED_EMAIL`): las cuentas sin verificar no guardan progreso ni
  reportan.
- **E2E** del esqueleto real, del cuerpo completo, del cuerpo de Z-Anatomy y del cuerpo femenino
  del HRA, y en **Chromium,
  Firefox y WebKit** en la CI (ADR 0035).
- **Mediciones** del esqueleto, del cuerpo completo, del cuerpo de Z-Anatomy y del cuerpo
  femenino del HRA (docs/performance/SKELETON_MEASUREMENTS.md, BODY_MEASUREMENTS.md,
  Z_ANATOMY_MEASUREMENTS.md y HRA_MEASUREMENTS.md).

### Cambiado

- Contrato de la API 1.6.0: `/api/v1/assessments/`, `/api/v1/learning/cases/`, el nivel
  `MASTERED` y los contadores de evaluación en el progreso (compatible).
- Completar una actividad ya no baja a «estudiada» una estructura dominada.
- La licencia se muestra con su versión («CC BY 4.0») en el manifiesto y la API.
- Neuroanatomía: aprobada desde la Fase 3 (aclaración del 13-12-2026); se corrigió la
  documentación que la daba por propuesta.
- Las E2E existentes ya no suponen que solo hay contenido ficticio.
- La auditoría de accesibilidad de las E2E espera a que la página no tenga peticiones en curso.

### Corregido

- Traducciones al español que faltaban en los filtros del glosario y de la bibliografía.
- La auditoría de accesibilidad cerraba Firefox 159 en la CI (SIGSEGV del proceso de contenido)
  al resolver axe las referencias ARIA con la API de reflexión de elementos; en Firefox se
  audita sin esa API, que la aplicación no usa (docs/TESTING.md, limitación 4).

### Retirado

- `openstax.org` de la red del entorno de desarrollo (15-12-2026): OpenStax no se usa.

### Seguridad

- Producción no arranca sin `RESEND_API_KEY` ni con un remitente de buzón gratuito o sin
  dominio.
- PRV-0004 (OpenStax) corregido: CC BY-NC-SA 4.0 y prohibición de ingerirlo en modelos de
  lenguaje; no se usa.

## [0.5.0] - 2026-12-13

Fase 5 (Aprendizaje): **plataforma académica funcional**. Incluye también las decisiones del
responsable del 9 de diciembre de 2026 y las correcciones de la primera CI en GitHub, que se
fusionaron en `main` con las Fases 1 a 4. Contrato de la API 1.4.0, compatible. **Todo el
contenido anatómico y didáctico sigue siendo FICTICIO** y está marcado como tal.

### Añadido

- **Lecciones, recorridos guiados y disecciones guiadas** (ADR 0029): modelo con pasos,
  estructuras clave, imágenes y citas; validación para enviar a revisión; flujo editorial con
  cuatro ojos; instantáneas y modelo de lectura; API pública `/learning/`.
- **Guía en el visor 3D** (ADR 0030): escenas declarativas por paso (vista, encuadre,
  selección, ocultar, aislar, disección y etiquetas), `sanitizeScene` y
  `AnatomyViewer.applyScene` en el núcleo; pestaña «Guía» con `?leccion=`, `?recorrido=`,
  `?diseccion=` y `?paso=`, anuncios para lectores de pantalla y guardado del paso.
- **Web de aprendizaje:** catálogo `/learning` con filtros y estado del usuario, página de
  cada actividad legible sin 3D, «Aprende más» en la ficha de cada estructura.
- **Biblioteca** `/library`: glosario con índice alfabético y búsqueda (`/anatomy/terms/`),
  imágenes con licencia y bibliografía citada con dónde se cita (`/references/sources/`).
- **Progreso** (ADR 0031): por actividad (paso actual, pasos vistos, finalizaciones), por
  estructura (vista y estudiada) y recomendaciones explicables; «Mi progreso» en
  `/app/progress`.
- **Verificación del correo y restablecimiento de la contraseña** (ADR 0028): enlaces
  firmados, correos asíncronos con Celery en el idioma de la petición, sin enumeración de
  cuentas, cierre de todas las sesiones al cambiar la contraseña; páginas `/forgot-password`,
  `/reset-password` y `/verify-email`, y aviso en el panel. En desarrollo, los correos se
  guardan en `apps/backend/tmp/emails/`.
- **Configuración** `/settings`: tema, idioma, preferencias del visor 3D y cuenta.
- Imágenes como activos de tipo `IMAGE` con texto alternativo y pie bilingües; el texto
  alternativo en español es obligatorio para aprobarlas.
- Datos ficticios: un esquema PNG generado por el proyecto, dos lecciones, un recorrido y una
  disección guiada (que **no es un protocolo de disección**).
- Plurales en la interfaz («1 paso», «4 pasos») con `Intl.PluralRules` (actualización del
  ADR 0007).
- E2E: verificación del correo y contraseña olvidada con los correos reales del entorno de
  desarrollo, aprendizaje sin sesión y con sesión (guía con WebGL, progreso) y **auditoría de
  accesibilidad con axe** (WCAG 2.1 A y AA) en las pantallas principales, en los dos temas.
- ADR 0028 a 0031; propuestas RA-12 a RA-16 en el registro de revisión académica.
- ADR 0025 (revisión académica), 0026 (fuentes 3D iniciales y Blender) y 0027 (perfiles de
  referencia y objetivos de rendimiento).
- [Registro de revisión académica](anatomy/ACADEMIC_REVIEW.md) con las propuestas generadas
  con IA pendientes de revisar.
- Registro de procedencia: campo de permisos de redistribución. Para aprobar material hay que
  determinarlo y describir las modificaciones; un activo solo se aprueba si su material
  permite el uso comercial y la redistribución.
- Evaluación de Z-Anatomy (CC BY-SA 4.0, sin los componentes no comerciales o sin licencia) y
  de BodyParts3D (licencia vigente por verificar en la fuente oficial). Nada incorporado.
- Pruebas E2E con diagnóstico del navegador, y la CI vuelca los registros de Docker cuando
  algo falla.

### Cambiado

- La navegación incluye «Aprendizaje», «Biblioteca», «Mi progreso» (con sesión) y el acceso a
  la configuración; «Mi panel» ya no queda marcado dentro de `/app/progress`.
- El manifiesto del visor y los modelos 3D de una estructura solo sirven activos `MODEL_3D`, y
  la lista de modelos del visor los pide así: las imágenes nunca llegan al visor.
- En desarrollo, las peticiones de cuenta admiten 30 por minuto (10 en producción) para poder
  repetir las E2E.
- El tono `warning` del tema claro pasa de `#b45309` a `#92400e`.
- Los cursos (`GET /learning/courses/`) pasan de la Fase 5 a la 8, con las instituciones.

### Corregido

- **Seguridad:** sin `DJANGO_NUM_PROXIES`, DRF tomaba la IP del cliente de la cabecera
  `X-Forwarded-For` tal como llegaba y se podían esquivar los límites de peticiones (también
  el de inicio de sesión). Producción exige ahora un valor explícito.
- **Accesibilidad** (encontrado por la auditoría con axe): nombres accesibles del logotipo y
  de los botones de idioma que no contenían su texto visible (WCAG 2.5.3); contraste en el tema claro de la marca FICTICIO (4,08:1) y de las tarjetas del atlas sin contenido (4:1), y, por la prueba de contraste ampliada, de las insignias de marca (4,41:1); enlaces dentro de un texto que solo se distinguían
  por el color (WCAG 1.4.1); etiquetas de los filtros que envolvían el control.
- El aviso de restablecimiento de la API trataba de usted; ahora tutea, como la web.
- La CI de GitHub fallaba porque los GLB ficticios se habían generado con Node 22. Se
  regeneran con Node 24 (`.nvmrc`), y la prueba de regeneración idéntica solo se exige con esa
  versión.
- Las E2E de la CI de GitHub fallaban con la web en blanco (404 en `/@vite/client`):
  `pnpm install` en el anfitrión reemplazaba las carpetas `node_modules` que Docker crea vacías y
  de root, y el contenedor web perdía sus volúmenes. La CI instala ahora las dependencias del
  anfitrión antes de levantar el stack y comprueba que Vite sirve los módulos de la web, y la
  comprobación de salud del contenedor web pide `/@vite/client`. La guía de desarrollo local
  explica cómo evitarlo y cómo recuperarse (`docker compose restart web`).
- Dos E2E del visor agotaban en GitHub la espera de imagen estable: entre capturas seguidas del
  lienzo quieto, un píxel del texto superpuesto variaba en 1 unidad sin que WebGL volviera a
  pintar, y la espera exigía capturas idénticas. Las capturas se comparan ahora con una
  tolerancia de 2 unidades por canal, y el error describe qué cambia (píxeles, tamaño, pintado
  WebGL y texto superpuesto) para diagnosticarlo desde el registro de la CI.

## [0.4.0] - 2026-12-09

Fase 4 (Integración): atlas 3D conectado a la base de datos y **primera demostración
funcional** (sección 25). Contrato de la API 1.3.0, compatible. **Todo el contenido sigue siendo
FICTICIO** y está marcado como tal: no es anatomía validada.

### Añadido

- Atlas público en `/atlas` (ADR 0023):
  - inicio con buscador, exploración por sistemas (sin enlace a los que no tienen contenido) y
    árbol de regiones con su recuento;
  - páginas de sistema y de región (migas de pan, subregiones, modelos 3D de la región y sus
    estructuras, con filtro por tipo y «Cargar más»);
  - ficha anatómica completa en `/atlas/structures/:id` con los atributos de la sección 7.4 por
    tipo, función, aplicación clínica, relaciones por categoría, jerarquía, terminología,
    identificadores, bibliografía con enlaces verificables, «Ver en el modelo 3D» y reporte de
    errores para usuarios con sesión;
  - resultados de búsqueda en `/atlas/search?q=`.
- Ficha por tipo construida a partir de las relaciones tipadas (`buildCardModel`, ADR 0022),
  compartida por el atlas y el visor; la correspondencia es una propuesta pendiente del revisor.
- Buscador global en la cabecera: combobox accesible con sugerencias, teclado y página de
  resultados.
- Visor (ADR 0024):
  - ficha compacta en el panel derecho, en su propia columna desde 1280 px;
  - estructuras relacionadas seleccionables en 3D y «Resaltar» por sección;
  - «Ver el recorrido en el modelo» para nervios y vasos;
  - enlace profundo `?estructura=<id>`;
  - región actual enlazada, vista de árbol anatómico y barra rápida inferior (acercar, alejar,
    encuadrar y vistas).
- `viewer-core`: comando `zoom(1 | -1)`.
- API: `total_structure_count` en las regiones (con subregiones, sin repetir).
- Búsqueda de estructuras: tolerancia a erratas en palabras de 4 letras o más y orden por
  relevancia cuando no se pide otro orden (índice de trigramas existente).
- Datos ficticios: segundo músculo (también en el modelo 3D), plexo fuera del modelo, trayectos
  de nervio y vasos, raíces y tipo de fibras, detalles de la articulación con sus superficies,
  caras, bordes y accidentes de los huesos, nombres en latín, sinónimos, función y aplicación
  clínica, y relaciones de inervación sensitiva, ramas y vecindad (12 estructuras, 20
  relaciones, 20 nodos).
- Pruebas: E2E `first-demo.spec.ts` con los 13 pasos de la sección 25 y del buscador al visor;
  pruebas unitarias de la ficha por tipo, del árbol de regiones y del modelo, de las páginas del
  atlas y del buscador.
- ADR 0022, 0023 y 0024 e [informe de la Fase 4](reports/PHASE_4_REPORT.md).

### Cambiado

- `GET /api/v1/anatomy/assets/?region=` incluye las subregiones, como ya hacía el listado de
  estructuras.
- El músculo ficticio pasa a llamarse «Músculo de ejemplo A». El modelo ficticio se ha
  regenerado: hay que volver a crear los datos con `seed_fictitious_content --reset`.
- La ficha de la selección deja de tapar el modelo desde 1280 px; la licencia y la barra rápida
  se apilan para no solaparse.
- Los datos del atlas (catálogos, fichas y relaciones) se consultan desde `features/atlas/api.ts`,
  compartido con el visor.
- Portada y panel enlazan el atlas; versión 0.4.0.

### Corregido

- Las guías de las relaciones entre estructuras pares cruzaban el plano medio: ahora se trazan
  instancia a instancia, del mismo lado (error presente desde la Fase 3).

## [0.3.0] - 2026-12-08

Fase 3 (Motor 3D): visor 3D funcional. Contrato de la API 1.2.0. **Solo incluye un modelo
geométrico FICTICIO de prueba:** ningún modelo anatómico real.

### Añadido

- `packages/viewer-core`: núcleo del visor sobre Three.js, sin React (ADR 0018). Contiene:
  - los 16 componentes de la sección 8.4, más `PointerInput` y `BenchmarkRunner`;
  - la fachada `AnatomyViewer`, con comandos, estado observable y eventos;
  - adaptadores para camera-controls y para GLTFLoader con Draco, KTX2 y Meshopt.
- Visor web público en `/viewer` (lista de modelos) y `/viewer/:id`, con las 20 funciones
  de la sección 8.2:
  - rotación, zoom y desplazamiento;
  - selección individual y comparación de hasta 4 estructuras, con resaltado;
  - ocultar, mostrar, aislar (también con el resto translúcido) y transparencia por
    estructura y por capa;
  - 13 capas y disección virtual progresiva;
  - planos sagital, coronal y transversal;
  - etiquetas por instancia y sin solapes;
  - relaciones publicadas resaltadas en el modelo;
  - búsqueda en tres idiomas, filtros por sistema y región, vistas anatómicas y cámara
    configurable.
- Carga progresiva (LOW y después el nivel preferido), verificación SHA-256, caché LRU con
  liberación de memoria, cancelación de cargas y conservación del estado al cambiar de nivel
  de detalle.
- Rendimiento:
  - perfiles LOW, MEDIUM y HIGH y pintado bajo demanda;
  - calidad adaptativa con parámetros provisionales (ADR 0021);
  - métricas de la sección 18, medición reproducible de 10 s y exportación en JSON;
  - [protocolo de medición](performance/MEASUREMENT_PROTOCOL.md).
- Accesibilidad del visor: teclado completo en el lienzo, anuncios `aria-live`, pestañas
  WAI-ARIA, lista de estructuras como alternativa al 3D y movimiento reducido.
- `tools/asset-pipeline`: modelo geométrico ficticio determinista (HIGH de 184 KiB y LOW de
  19 KiB con Draco) e inspección de GLB con glTF Transform (ADR 0020).
- Plugin de Vite `viewerAssets`: decodificadores Draco y Basis desde el propio origen, con su
  aviso de licencia en el build, y `/dev-assets/` solo en desarrollo.
- `seed_fictitious_content`:
  - 10 estructuras (nuevas: piel, fascia y vena) y 9 relaciones;
  - activo con dos archivos (tamaño y SHA-256 incluidos) y 18 nodos mapeados.
- Pruebas:
  - 93 unitarias del núcleo (99,6 % de sentencias);
  - 36 nuevas en la web, con el visor y el plugin;
  - 7 de las herramientas de activos;
  - 2 E2E del visor con WebGL real (SwiftShader).
- CI:
  - pruebas del núcleo con umbral de cobertura y de las herramientas de activos;
  - datos ficticios antes de las E2E;
  - WebGL por software en Playwright.
- Documentación:
  - [3D_ENGINE](3D_ENGINE.md) reescrito;
  - ADR 0018-0021;
  - [informe de la Fase 3](reports/PHASE_3_REPORT.md).

### Cambiado

- Contrato 1.2.0: cada nodo del manifiesto incluye `name` (español, inglés y latín) de su
  estructura.
- En desarrollo, `ANATOMY_ASSETS_BASE_URL` vale `/dev-assets` por defecto (también si el `.env`
  lo deja vacío). Las pruebas lo fijan vacío.
- La navegación principal enlaza el visor 3D, y el panel y la portada describen la fase actual.
- Versión 0.3.0 (backend, web, cliente de la API, E2E y paquetes nuevos).

### Corregido

- **Cierre de sesión desde una ruta privada:** a veces llevaba a `/login?next=/app` en lugar de
  a la portada. La navegación era una transición de baja prioridad y la sesión se borraba
  antes. Ahora la navegación se confirma al momento (`flushSync`).

## [0.2.0] - 2026-12-08

Fase 2 (Modelo anatómico): base de conocimiento preparada para todos los sistemas.
Contrato de la API 1.1.0. **No incluye contenido anatómico real.**

### Añadido

- Módulo `anatomy`:
  - catálogos del documento maestro: 15 sistemas, 24 regiones jerárquicas, 13 disciplinas
    y 16 tipos de relación con su inverso;
  - estructuras con código `AL-000001`, nombres en español, inglés y latín, sistemas y
    regiones, jerarquía sin ciclos, identificadores TA2/FMA, detalles por tipo, accidentes,
    variantes y citas;
  - relaciones tipadas con calificadores, accidentes y contexto;
  - flujo editorial con cuatro ojos, versiones inmutables y modelo de lectura publicado;
  - reportes de errores.
- Módulo `references`: fuentes bibliográficas verificables (DOI, PMID, ISBN o URL).
- Módulo `assets`:
  - registro de procedencia en base de datos (las 4 fuentes de la Fase 1, en evaluación);
  - activos 3D y sus archivos;
  - mapeo nodo ↔ estructura con lateralidad;
  - manifiesto del visor.
- API pública `/api/v1/anatomy/`: 12 endpoints (catálogos, listado con búsqueda sin tildes
  y filtros, ficha, relaciones desde ambos lados, activos, manifiesto, variantes, reportes).
- Herramienta editorial sobre la administración de Django:
  - acceso por roles;
  - edición solo en borrador;
  - botones de transición con confirmación;
  - auditoría;
  - traducción completa al español.
- Auditoría (`audit_logs`) de cambios, transiciones, roles y eventos de seguridad.
- Detección de reutilización de refresh tokens y purga diaria de tokens caducados (servicio
  `beat` de Celery).
- Comando `seed_fictitious_content` con datos ficticios de desarrollo; producción no permite
  publicarlos.
- Pruebas: 148 del backend (97,56 % de cobertura), incluida una prueba de concurrencia real,
  y 5 de extremo a extremo.
- Documentación:
  - ADR 0011-0017;
  - guía editorial;
  - modelo anatómico implementado;
  - informe de la Fase 2.

### Cambiado

- Los errores 404 que lanza Django dentro de la API usan el formato uniforme y el mensaje
  traducido, sin nombres de modelos internos.
- Los campos URL de la administración asumen `https` (comportamiento de Django 6).
- El restablecimiento de la contraseña y la verificación del correo pasan de la Fase 2 a la
  Fase 5 ([SECURITY](SECURITY.md#pendientes)).

## [0.1.0] - 2026-12-08

Fase 1 (Fundamentos): infraestructura local funcional. **No incluye contenido anatómico.**

### Añadido

- Monorepositorio con pnpm 10, Node 24 LTS, TypeScript 6 en modo estricto, Prettier,
  EditorConfig, `.gitattributes` y configuración de VS Code.
- Backend Django 5.2 LTS + DRF como monolito modular:
  - `core`: estado del servicio (`/api/v1/health/`), formato uniforme de errores,
    paginación y tarea de Celery de comprobación.
  - `accounts`: usuarios con correo como identificador, roles en tablas (`roles`,
    `user_roles`) y permisos por rol en el backend.
  - Autenticación JWT: registro, inicio y cierre de sesión y renovación con rotación; el
    refresh token va en una cookie `httpOnly` y hay protección CSRF por cabecera.
  - Ajustes por entorno (desarrollo, pruebas y producción), Argon2, límites de peticiones,
    traducción al español y OpenAPI con Swagger.
- `@anatomy-lab/api-client`: tipos generados desde el esquema OpenAPI y cliente tipado.
- Aplicación web React 19 + Vite 8 + Tailwind 4:
  - Portada, registro, inicio de sesión, panel y estado del sistema.
  - Modo oscuro y claro, español e inglés y sesión renovada de forma transparente.
- Docker Compose con PostgreSQL 17, Redis 7, API, worker de Celery y web, todos con
  comprobación de salud.
- Pruebas: 55 del backend, 99 de la web (incluido el contraste de los colores), 3 del
  cliente y 3 de extremo a extremo con Playwright.
- Integración continua en GitHub Actions (backend, frontend y E2E).
- Scripts de verificación del entorno para Windows (`.ps1`) y para Linux, macOS y WSL
  (`.sh`).
- Plan de la aplicación móvil (`apps/mobile/README.md`).
- Documentación:
  - Los 14 documentos obligatorios, 10 ADR y el análisis inicial.
  - La guía de instalación en Windows 11, el registro de procedencia y el informe de la
    Fase 1.

### Corregido (durante la fase)

- Los parámetros `?next=` con caracteres de control ya no permiten una redirección abierta.
- Volver a la página pedida tras iniciar sesión ahora funciona aunque el formulario ya no
  esté visible.
- La suite del backend usa siempre los ajustes de prueba, aunque Docker defina
  `DJANGO_SETTINGS_MODULE`.
- La cabecera se adapta al móvil sin ocupar tres filas.
- Contraste WCAG AA:
  - Texto de las insignias de éxito.
  - Color de acento.
  - Borde de los campos de formulario (nuevo token `border-strong`).
