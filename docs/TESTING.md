# Pruebas

> Estrategia y ejecución de las pruebas. Las cifras del inventario son de la Fase 10 (22 de
> diciembre de 2026): las del backend y la web, de la ejecución local completa; las de la CI de
> cada envío se anotan en el [informe de la Fase 10](reports/PHASE_10_REPORT.md). Las de la app
> móvil son de la Fase 9, que es la última que la cambia.

## Principios

- Se prueba el comportamiento observable, no la implementación.
- **Dependencias reales cuando es viable:** el backend se prueba contra PostgreSQL y Redis
  reales, no contra SQLite ni simulaciones.
- En la web, la red se simula en el límite (`fetch`) con respuestas que siguen el contrato
  OpenAPI.
- Las E2E recorren el stack completo (web, API, base de datos y Redis).
- Datos de prueba siempre ficticios (`example.com`, «Ana Ficticia»).
- **Nunca se afirma que una prueba pasó sin haberla ejecutado.**

## Inventario

| Suite                                    | Herramientas                                                         | Pruebas                                                                     | Cobertura                         | Umbral en la CI  |
| ---------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------- | ---------------- |
| Backend                                  | pytest, pytest-django, pytest-cov                                    | 587                                                                         | 97,24 %                           |
| Web                                      | Vitest, React Testing Library, jsdom                                 | 342                                                                         | 96,78 % sentencias, 86,98 % ramas |
| Núcleo del visor                         | Vitest (Node, sin WebGL)                                             | 107                                                                         | 99,72 % sentencias, 93,9 % ramas  | Igual que la web |
| Dominio compartido (`anatomy-domain`)    | Vitest (Node)                                                        | 15                                                                          | 97,19 % sentencias, 91,66 % ramas | Igual que la web |
| Puente del visor móvil (`viewer-bridge`) | Vitest                                                               | 24                                                                          | 97,92 % sentencias, 97,47 % ramas | Igual que la web |
| App móvil                                | Jest (jest-expo), React Native Testing Library                       | 125                                                                         | 82 % sentencias, 74,49 % ramas    |
| Herramientas 3D                          | Vitest (Node)                                                        | 31 (1 solo con las fuentes de BodyParts3D y la versión de Node de `.nvmrc`) | —                                 | —                |
| Cliente de la API                        | Vitest                                                               | 3                                                                           | —                                 | —                |
| Extremo a extremo (web)                  | Playwright (Chromium; en la CI, también Firefox y WebKit) y axe-core | 55 por navegador                                                            | —                                 |
| App en Android e iOS                     | Maestro en el emulador de Android y el simulador de iOS (CI)         | 8 flujos por plataforma                                                     | —                                 | —                |

### Backend (`apps/backend/tests`)

| Archivo                                              | Qué cubre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `accounts/test_models.py`                            | Catálogo de roles sembrado, normalización y unicidad del correo, asignación de roles, superusuario                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `accounts/test_auth_api.py`                          | Registro, inicio y cierre de sesión, renovación con rotación y lista negra, cookies, CSRF, límites (también con una cabecera `X-Forwarded-For` inventada), idioma, cuentas desactivadas o borradas, hash                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `accounts/test_permissions.py`                       | Permisos por rol y obligación de declarar los endpoints públicos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `accounts/test_token_security.py`                    | Reutilización de refresh tokens (fuera y dentro del margen, tokens falsificados), purga de caducados, tarea programada y **concurrencia real** de dos rotaciones simultáneas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `accounts/test_email_flows.py`                       | Verificación del correo (enlace firmado, caducidad, cambio de dirección, idempotencia, reenvío, `409`) y restablecimiento (sin enumeración de cuentas, un solo uso, reglas de contraseñas, cierre de todas las sesiones), correos en el idioma de la petición, espera entre envíos y tarea de Celery                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `learning/test_learning.py`                          | Escenas (forma, errores explicados, normalización) y requisitos para enviar a revisión (estructuras en el modelo 3D, estructuras clave publicadas, sin material ficticio en contenido real, mínimos de cada tipo, pasos de disección coherentes), cuatro ojos, instantánea y modelo de lectura, escenas efectivas de recorridos y disecciones, retirada, API pública (solo lo publicado, filtros por estructura, región, nivel y texto, resumen y detalle con las URL de las imágenes) y administración editorial                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `learning/test_library.py`                           | Glosario (por letra, filtros por idioma, tipo y texto, índice por letra), estructuras retiradas que salen del glosario y de la bibliografía, y bibliografía solo del contenido publicado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `progress/test_progress.py`                          | Progreso: requiere sesión, actividad sin empezar, pasos y estructuras vistas, pasos fuera de la actividad, completar y estructuras estudiadas, volver a empezar sin perder el historial, resumen y recomendaciones (también para usuarios nuevos), privacidad (cada usuario solo ve lo suyo) y actividades retiradas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `assessments/test_generation.py`                     | Generación de preguntas (ADR 0040): normalización del spotter (mayúsculas, tildes, artículos y palabras de lado), contenido real o ficticio sin mezclar, lo devuelto para corrección que no se pregunta, alcance por sistema y por región con subregiones, sorteo reproducible con la semilla, tipos sin preguntas que dejan paso a los demás, distractores de sistema y de región (ni la región, ni sus antepasados, ni sus subregiones), distractores de relación de otra región, otras respuestas correctas y cadenas de ramas excluidas, relaciones simétricas por los dos extremos, identificación con las partes modeladas, nombres aceptados del spotter y fuentes de cada pregunta                                                                                                                                                                                                                                                                                                                   |
| `assessments/test_attempts.py`                       | API de intentos: evaluaciones públicas, intentos y estadísticas con sesión, validación de la práctica, preguntas congeladas sin su clave, falta de contenido, evaluación con sus ajustes, práctica con corrección definitiva, identificación y spotter corregidos en el servidor, examen sin corrección hasta terminar y con respuestas que cambian, plazo y tiempo por estación aplicados por el servidor, privacidad, dominio (tres aciertos seguidos y vuelta atrás con un fallo) y estadísticas que solo cuentan práctica y exámenes terminados                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `assessments/test_assessments.py`                    | Validación de las evaluaciones (identificador reservado, tipos, modelo aprobado, contenido real o ficticio), su configuración y publicación en la administración con auditoría, las dos evaluaciones ficticias de `seed_fictitious_content` y su limpieza, y que completar una actividad no baja una estructura dominada                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `learning/test_clinical_cases.py`                    | Casos clínicos: requisitos para enviarlos (presentación, preguntas, de tres a cinco opciones desde la A, opción correcta con texto, estructuras publicadas), publicación con las respuestas guardadas pero fuera de la API pública, resolución en el laboratorio con la explicación y las fuentes, dominio de la estructura, casos que no existen y la administración                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `anatomy/test_models.py`                             | Catálogos del documento maestro, tipos de relación, regiones sin ciclos, nombres únicos, jerarquía sin ciclos, restricciones de relaciones (autorrelación, calificadores, simétricas, duplicados, reglas de dominio, accidentes), detalles por tipo, citas, prevalencia, fuentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `anatomy/test_editorial_workflow.py`                 | Estados, permisos, cuatro ojos, notas obligatorias, versiones, proyección publicada, revisiones que no se filtran, retirada y reactivación, bloqueo de datos ficticios, fuentes verificables y reales                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `anatomy/test_public_api.py`                         | Catálogos con recuentos (también con subregiones), listado solo publicado, filtros, búsqueda sin tildes, con erratas y por relevancia, ficha, relaciones desde ambos lados, relaciones ocultas, variantes, reportes (permisos, validación, límite), 404 en formato uniforme                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `anatomy/test_admin.py`                              | Acceso por roles sin `is_staff`, edición solo en borrador, botones según rol y cuatro ojos, confirmación de transiciones, borrado, auditoría, roles concedidos, escalada de privilegios, procedencia, verificación masiva de nodos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `anatomy/test_admin_editing.py`                      | Edición real con tablas en línea, borrado auditado, aprobación y retirada de activos, invalidación de mapeos, resolución de reportes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `anatomy/test_seed_command.py`                       | Datos ficticios publicados (12 estructuras, 20 relaciones, activo con dos archivos cuyo tamaño y SHA-256 coinciden con el modelo generado, 20 nodos con capa y lateralidad, imagen, dos lecciones, un recorrido y una disección), fichas de la primera demostración (trayecto, territorios, accidentes, articulación) y rechazo donde no se permiten                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `assets/test_assets.py`, `assets/test_assets_api.py` | Registro sembrado, aprobación de procedencia (solo administradores, 10 pasos), activos (procedencia aprobada y comercial, archivos), retirada en cascada, manifiesto, API pública de activos, imágenes (texto alternativo obligatorio para aprobarlas, filtro por tipo y por estructura, nunca en el manifiesto ni en los modelos 3D de una estructura)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `core/test_health.py`                                | Estado con PostgreSQL y Redis reales y respuestas 503 ante fallos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `core/test_errors.py`                                | Formato uniforme en 404, 405 y 500 (sin detalles internos), límite de paginación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `core/test_audit.py`                                 | Auditoría: secretos ocultos y valores acotados                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `core/test_infrastructure.py`                        | Ajustes de prueba activos, tarea de Celery, esquema OpenAPI válido y completo, Swagger, administración, validaciones de los ajustes de producción (clave, hosts, `WEB_APP_URL` HTTPS, `DJANGO_NUM_PROXIES`, clave de Resend, remitente con dominio propio y cobro sin el proveedor simulado ni sin un proveedor real), `check --deploy` (también con `--fail-level WARNING`) y, desde la Fase 10, lo de la imagen de producción: WhiteNoise y registros JSON, orden de los middleware, rutas de salud sin redirección, seguimiento de errores solo con DSN, `collectstatic` con los ajustes del build (manifiesto, huellas y gzip) y la ruta de la administración nunca en la raíz                                                                                                                                                                                                                                                                                                                           |
| `core/test_observability.py`                         | Fase 10 (ADR 0053): identificador de petición (cabecera, entrante válido o no, en los registros), formato JSON, eventos de error sin datos personales ni secretos, opciones de privacidad del seguimiento de errores, salud de vida y del planificador (latido reciente, antiguo o ausente, caché caída) y la orden `healthcheck` (directa, con fallos y `--http` contra un servidor real)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `core/test_query_budget.py`                          | Fase 10: presupuesto de consultas SQL de los endpoints públicos y del curso; listar más resultados o tener más módulos y elementos no cuesta más consultas (sin N+1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `core/test_demo.py`                                  | Demostración pública (ADR 0055): sus ajustes son los de producción con los ejemplos, el pago simulado y sin correos; pasan `check --deploy`; rechazan la clave de pagos de desarrollo o corta y conservan las salvaguardas de producción; `setup_demo` se niega fuera de la demostración, carga todo en orden, deja sin contraseña las cuentas editoriales, no imprime contraseñas, se puede repetir y toma las contraseñas del entorno                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `core/test_static_edition.py`                        | Edición estática (ADR 0056): `export_static_edition` escribe todos los archivos y todos los grupos de fichas (también vacíos); cada archivo es exactamente la respuesta de la vista real (listado, ficha, relaciones, activos, catálogos y errores); los datos auxiliares casan con sus elementos; las URL de los modelos son relativas; ningún archivo contiene «@»; sustituye una exportación anterior pero nunca vacía otra carpeta; límites de `--shards`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `core/test_mail.py`                                  | Adaptador de Resend sin red: cuerpo de la API (texto, HTML, copias, respuesta y cabeceras), autorización e `Idempotency-Key`, rechazo y caída de la red, adjuntos, clave y URL HTTPS obligatorias                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `accounts/test_verified_email_requirement.py`        | Verificación obligatoria al abrir el registro: desactivada en desarrollo, `403 email_not_verified` al guardar el progreso o reportar sin verificar, lectura permitida y cuentas verificadas sin restricciones                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `review/test_review.py`                              | Revisión académica: estado por versión (pendiente, aprobada, devuelta, no aplicable), solo revisores con titulación, independencia de quien preparó la versión, observaciones y aspectos obligatorios, historial y auditoría, restricción de la base de datos, API (ficha, relaciones y actividades) y administración (lectura sin edición, formulario, historial de solo lectura, filtro)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `anatomy/test_skeleton_import.py`                    | Esqueleto real de BodyParts3D: la curación cubre los 147 conceptos del modelo, importación por el flujo de cuatro ojos con la procedencia aprobada por un administrador del sistema, fichas, nombres con su fuente, disco T12-L1, activo con tres niveles, 242 nodos verificados con lateralidad, idempotencia y rechazos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `anatomy/test_fma_relations.py`                      | Relaciones de FMA (ADR 0036): el lector solo analiza el archivo verificado por su SHA-256, correspondencia de las clases con lado con la estructura genérica más cercana, exclusión de las reflexivas, archivo versionado coherente con la versión verificada y las reglas de dominio (909 relaciones, nervios con nombre), importación por el flujo de cuatro ojos con la procedencia aprobada, citas con las aserciones, relaciones en la API, idempotencia y rechazos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `anatomy/test_bodyparts3d_body.py`                   | Cuerpo completo (ADR 0037): concepto propio de cada malla, estructura genérica y lado, zonas que heredan el grupo de su todo, conceptos sin clasificar, reglas de curación (tipo, sistemas, regiones, plantillas), inventario y curación versionados coherentes (el esqueleto idéntico), comando que verifica sus fuentes e importación por el flujo de cuatro ojos con el mapeo y el lado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `anatomy/test_z_anatomy.py`                          | Cuerpo de Z-Anatomy (ADR 0038): lado por el sufijo, limpieza de nombres y equivalencias explícitas antes que FMA, lo que no entra y por qué (fuera de los sistemas, sistema nervioso central, oído interno, riñón), correspondencia con FMA o con la TA2, grupos y tipos nuevos, nombres de la TA2 o propuestos (y los de los nervios que ya tenía el proyecto), regiones de los nervios por las colecciones, lectura de TA2.csv, archivos versionados coherentes, comando que verifica sus fuentes, importación por el flujo de cuatro ojos con el mapeo y el lado, revisión de los nervios que ganan modelo 3D e importación sin BodyParts3D rechazada                                                                                                                                                                                                                                                                                                                                                     |
| `anatomy/test_hra.py`                                | Cuerpo femenino del Human Reference Atlas (ADR 0039): normalización de nombres y lados, índice de FMA (etiquetas exactas antes que las de las parcelaciones), cada regla de identificación (crosswalk FMA y Uberon, etiqueta, equivalencia, Uberon sin FMA, nombre, homólogo, grupo, corrección explícita, contexto), lo que no entra (placenta, puntos de referencia), lado por la posición con el cerebro reflejado, mitades de estructuras impares, reutilización de las clases con lado que ya existen, correcciones caducadas que detienen la curación, grupos por componente del HRA, curación de las estructuras nuevas (nombres, tipos, regiones, par o impar), lectura del GLB (transformaciones, cajas, sumas, nombres repetidos), de Uberon y del crosswalk, archivos versionados coherentes, comando de curación con fuentes verificadas e importación por el flujo de cuatro ojos (también lo identificado solo por Uberon y la reutilización que exige importar antes BodyParts3D y Z-Anatomy) |
| `institutions/test_institutions.py`                  | Instituciones (ADR 0045): solo sus miembros las ven, invitaciones (correo con el enlace, caducidad, anulación, una abierta por correo y rol, límite de peticiones), aceptar solo con el correo invitado y verificado, rechazar, roles por persona sin dejar la institución sin administración, quitar a un miembro de todos sus cursos y estadísticas agregadas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `institutions/test_courses.py`                       | Cursos (ADR 0046): crear (docentes y administración), código para entrar (normalizado, cerrado, nuevo, dominios de correo), salir, profesorado (no el último), grupos, módulos y su orden, elementos (actividades publicadas o evaluaciones del curso, contenido real o ficticio), estados del curso y quién ve qué                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `institutions/test_course_assessments.py`            | Evaluaciones del curso: solo los estudiantes inscritos, ventana, intentos, grupos, intento retomado, resultados al cierre (sin puntuación ni corrección hasta la hora, dominio aplazado y tarea que lo aplica), fuera del laboratorio público y referencia al curso en el intento                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `institutions/test_grades.py`                        | Calificaciones (celdas de actividades y evaluaciones, resultados ocultos al estudiante y visibles para el docente, grupos), CSV con encabezados traducidos y estadísticas del curso                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `institutions/test_rules.py`                         | Reglas de los modelos (dominios, estados de una invitación, ventana de un elemento), errores de cada caso de uso, administración del sistema, invitaciones a una institución desactivada y referencias desconocidas en la API                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `institutions/test_seed.py`                          | Institución FICTICIA de desarrollo: necesita el contenido ficticio, crea un curso que funciona (código ANATEJEM, grupos, elementos, cuentas) y se recrea con `--reset`; prohibida sin datos ficticios                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `institutions/test_licenses.py`                      | Licencia Institution (ADR 0050): sin licencia vigente, solo lectura (se ve y se limpia, pero crear y avanzar responden `license_required`), invitaciones y roles con licencia, plazas de estudiantes y docentes (`seats_exhausted`) e informe agregado en CSV                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `subscriptions/test_billing.py`                      | Planes sin precios, volver a pagar justo al terminar el periodo, reabrir una segunda suscripción, cobro desactivado o sin proveedor, «Mi plan», pago simulado correcto, rechazado o cancelado, validación, páginas simuladas privadas y solo en desarrollo, cancelar y deshacer, Plus concedido, eventos firmados aplicados una vez, cobro fallido con gracia, firmas caducadas o falsas, eventos mal formados, pago duplicado, caducidad de suscripciones, sesiones y concesiones                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `subscriptions/test_entitlements.py`                 | Origen del plan: anónimo y cuentas nuevas Free, concesiones con y sin fin, miembros de una institución con licencia que incluye Plus, licencias no vigentes, instituciones inactivas, personal de la plataforma y caché por usuario                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `subscriptions/test_premium.py`                      | Permisos premium: actividades Plus como muestra, completas con Plus, su progreso y su sincronización sin Plus (`plus_required`), casos ampliados y paquetes sin conexión con muestras                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

`pyproject.toml` fuerza `--ds=config.settings.test` porque `DJANGO_SETTINGS_MODULE`
(definida en Docker) tendría prioridad; una prueba lo vigila.

Los datos de prueba del módulo anatómico salen de `tests/anatomy/factories.py` y
`tests/assets/factories.py`: siempre llevan `[FICTICIO]` e `is_fictitious`. Las secuencias
de PostgreSQL no se deshacen entre pruebas, así que ninguna prueba depende de un código
concreto (`AL-…`, `PRV-…`).

### Web (`apps/web/src/**/*.test.ts(x)`)

- Utilidades: `src/test/api.ts` (`mockApi`, simulación de `fetch` por `"MÉTODO /ruta/"`,
  falla ante peticiones no previstas) y `src/test/render.tsx` (`renderApp(ruta)` con las
  rutas reales).
- `src/test/setup.ts` reinicia almacenamiento, stores, tema, idioma y caché antes de cada
  prueba.
- **Edición estática** (`src/static-edition/`, ADR 0056). Cubre el puerto de `pg_trgm` con
  valores sacados de PostgreSQL 17, la normalización como la del backend y la paginación de DRF.
  De la API estática prueba los filtros de cada listado, la búsqueda con erratas y su orden, los
  404 en dos idiomas, el 503 de lo que necesita el servidor y el formato de la exportación.
  También el arranque que sustituye `fetch` y la interfaz en modo estático: la franja, la portada
  sin cuentas, las páginas «necesita el servidor» y `/status` sin consultar al servidor. Fuera de
  la suite se comprobaron la paridad con el backend real y la web en un iframe aislado con la CSP
  de claude.ai (ADR 0056).
- Cubre i18n, validaciones, navegación segura, errores, stores, cliente HTTP y renovación de
  sesión, guardas de rutas, páginas de acceso, panel, estado del sistema, cabecera, página de
  error, script anti-parpadeo de `index.html` y **contraste de los tokens de color**
  (`src/styles/contrast.test.ts`).
- **Visor 3D** (`src/features/viewer/`): jsdom no tiene WebGL, así que `src/test/viewer.tsx`
  sustituye solo el lienzo de React Three Fiber (`FakeViewerCanvas`) y el analizador glTF. El
  núcleo funciona de verdad. Se prueban la lista de modelos, la carga, la selección, ocultar y
  aislar, la búsqueda y los filtros, la comparación, las relaciones, las capas y la disección,
  las herramientas, la calidad, la exportación de métricas, el teclado, las pestañas, los
  errores, las etiquetas y el hook en modo estricto. `ViewerCanvas.tsx` queda fuera de la
  cobertura unitaria: lo cubren las E2E con WebGL real.
- **Atlas** (`src/features/atlas/`, Fase 4): `src/test/anatomy.ts` aporta fichas, relaciones,
  catálogos y resultados FICTICIOS con la forma exacta del contrato. `card/sections.test.ts`
  prueba el perfil de cada tipo (músculo, nervio, hueso, articulación, vasos, órgano,
  compartimento), que cada relación aparezca una sola vez y la agrupación de las restantes. Las
  páginas cubren el inicio (sin enlaces a categorías vacías), sistemas con filtro por tipo y
  «Cargar más», regiones con migas de pan, subregiones y modelos, la ficha completa (secciones,
  relaciones, terminología, bibliografía, «Ver en el modelo 3D», no publicada), el reporte de
  errores con y sin sesión, la página de resultados y el buscador global con teclado y ratón.
- En el visor se prueban además la ficha compacta (secciones, «Resaltar» por sección, enlaces a
  fichas fuera del modelo), el enlace profundo `?estructura=` (también a una estructura que no
  está en el modelo), «Ver el recorrido», el árbol anatómico plegable y la barra rápida.
- **Aprendizaje, biblioteca y cuenta** (Fase 5): `src/test/learning.ts` aporta actividades,
  pasos, progreso, glosario y fuentes FICTICIOS con la forma del contrato. Se prueban el
  catálogo (agrupación, filtros, estado con sesión), la actividad legible sin 3D (objetivos,
  pasos, imagen con licencia, bibliografía, completar y volver a empezar), «Mi progreso», la
  biblioteca (índice alfabético, búsqueda, imágenes, bibliografía y teclado de las pestañas),
  «Aprende más» en la ficha, la navegación, la guía en el visor (escena aplicada al visor real,
  paso en la dirección y entre pestañas, paso guardado, completar, otro modelo, estructuras que
  faltan) y las páginas de la cuenta (contraseña olvidada, nueva contraseña, verificación del
  correo y aviso del panel; el código del enlace sale de la dirección) y la configuración
  (tema, idioma, preferencias del visor que vuelven a las automáticas y cuenta). Las pruebas
  del catálogo de textos comprueban también los plurales.
- **Plataforma universitaria** (Fase 8): `src/test/courses.ts` aporta instituciones, cursos,
  elementos, calificaciones y estadísticas FICTICIOS con la forma del contrato. Se prueban «Mis
  cursos» (entrar con el código y su error, crear un curso, aviso de invitaciones, enlace a la
  administración), las invitaciones (aceptar, rechazar, correo sin verificar), la vista del
  estudiante (contenido de su grupo, avance, intentos, plazos, resultados al cierre, empezar,
  continuar y salir), el panel docente (módulos, actividades y evaluaciones con sus reglas,
  edición, orden, borrado con confirmación, código y grupos, estudiantes, calificaciones con CSV,
  estadísticas, ajustes y profesorado, pestañas con el teclado), la administración institucional
  (roles, búsqueda, páginas, invitaciones, cursos y estadísticas) y el resultado de un intento
  con nota al cierre.
- **Planes y suscripciones** (Fase 9): `src/test/billing.ts` aporta planes, «Mi plan» y sesiones
  de pago FICTICIOS con la forma del contrato. Se prueban `/plans` (sin precios, «próximamente»,
  iniciar sesión o empezar el pago, cobro desactivado, pago cancelado), el pago simulado
  (correcto, rechazado, cancelado, ya cerrado), «Mi plan» (cancelar y mantener, Plus de la
  institución, concedido y con cobro fallido, Free), la muestra de una actividad Plus (también que,
  al recargar con sesión, se pide con el token y llega entera), las estadísticas avanzadas
  bloqueadas, la licencia y el informe de la administración institucional, el aviso de solo
  lectura y la dirección del pago (solo http(s)).
- `vite-plugins/viewerAssets.test.ts`: tipos y tamaños servidos, `HEAD`, 405, 403 ante `../`,
  404, decodificadores de la lista y build sin duplicados, con su aviso de licencia.

### Núcleo del visor (`packages/viewer-core/test`)

Pruebas en Node sobre objetos reales de Three.js: el raycasting, las cajas, los planos y los
materiales funcionan sin WebGL. `test/helpers.ts` aporta un modelo, un manifiesto, controles,
un renderer, un elemento con eventos de puntero, `fetch` y un analizador ficticios.

| Archivo               | Qué cubre                                                                                                                                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `basics.test.ts`      | Capas y orden de disección, emisor, store, perfiles, `detectQuality`, `chooseFile`, calidad adaptativa, métricas y resumen de fotogramas                                                                              |
| `materials.test.ts`   | Copia por malla, resaltado emisivo y por color, opacidad y profundidad, planos, varios materiales y restauración                                                                                                      |
| `scene.test.ts`       | Escena, luces y sombras, renderer (pérdida de contexto y errores de shader), vistas anatómicas, cámara, teclado, `zoom` y límites                                                                                     |
| `gltf.test.ts`        | `canCompileWasm`: sí donde WebAssembly compila; no si la página lo prohíbe (CSP sin `wasm-unsafe-eval`), y entonces Draco usa su decodificador en JavaScript (ADR 0056)                                               |
| `registry.test.ts`    | Nodos ↔ estructuras, grupos, nodo más profundo, nombres normalizados, ausentes, contexto, instancias, cajas y centros                                                                                                 |
| `interaction.test.ts` | Transparencia, visibilidad y sus motivos, resaltado, selección, raycasting (fantasma, opacidad, contexto que tapa, planos), disección, relaciones y etiquetas                                                         |
| `loading.test.ts`     | Descarga con progreso, SHA-256, errores HTTP, de red, de integridad y de análisis, cancelación, caché LRU, liberación y estimación de memoria                                                                         |
| `input.test.ts`       | Clic frente a arrastre, gestos de varios dedos, clic aditivo, paso del ratón, bloqueo y medición de rendimiento                                                                                                       |
| `viewer.test.ts`      | Fachada: carga progresiva que conserva el estado, caché, cancelación, errores, lienzo, clic y paso del ratón, comandos, cámara, calidad adaptativa, medición e informe                                                |
| `scenes.test.ts`      | Escenas de los pasos guiados: saneado (`sanitizeScene`), estado inicial antes de cada paso, ocultar, aislar, disección, selección, etiquetas, encuadre (también de lo oculto) y estructuras que no están en el modelo |

### Herramientas de activos (`tools/asset-pipeline/test`)

El esquema PNG ficticio de la Fase 5 se genera con aritmética exacta y su leyenda solo nombra
estructuras del modelo. El modelo ficticio tiene nodos únicos y respeta la convención de ejes (el músculo B queda
por detrás del A). El nivel LOW tiene
menos triángulos y usa Draco. Los GLB versionados coinciden con los metadatos de
`seed_fictitious_content` y regenerarlos produce los mismos bytes.

Las pruebas del **esqueleto** (Fase 6) comprueban el analizador OBJ (ejes, unidades y errores
de formato), la lateralidad, el inventario de la fuente (242 mallas en 147 estructuras), los
nodos con su concepto FMA y los GLB versionados (tamaño, SHA-256, triángulos, atribución,
altura y lado). La regeneración idéntica solo se ejecuta con las fuentes de BodyParts3D
(`BP3D_SOURCE_DIR`) y la versión de Node de `.nvmrc`.

Las del **cuerpo femenino del HRA** (`test/hra.test.ts`, ADR 0039) comprueban el paso de la
geometría a coordenadas del mundo (y su superficie), el rechazo de primitivas que no son de
triángulos o con índices fuera de la malla, el presupuesto de triángulos por superficie de cada
nivel, un nodo por malla con el material de su grupo (también las de contexto, sin estructura) y
que el inventario versionado coincide con `hra_model.json` y con los GLB de `dev-assets`.

### App móvil (`apps/mobile`)

Jest con jest-expo y React Native Testing Library. Los módulos nativos se sustituyen por dobles
en `apps/mobile/__mocks__`:

- un sistema de archivos en memoria con SHA-256 real;
- el llavero;
- la red, que se cambia desde cada prueba;
- los identificadores aleatorios.

La red de la API se simula en el límite (`fetch`) con respuestas del contrato. Los datos son
FICTICIOS: los compartidos están en `@anatomy-lab/anatomy-domain/testing`.

| Archivo                                                                               | Qué cubre                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services/session.test.ts`, `features/auth/`                                          | Sesión nativa: arranque con el llavero, rotación del refresh token, sesión rechazada, modo sin conexión, inicio de sesión y registro, respuestas nativas de `expo/fetch` (no son instancias de `Response`)                                                |
| `services/sync.test.ts`, `offline/syncQueue.test.ts`, `hooks/useSyncManager.test.tsx` | Cola de progreso: lotes de 200, rechazos y respuestas perdidas, sin red, eventos inválidos que no bloquean, envío compartido y por usuario; nunca con la sesión de otra persona; envío al abrir sesión, al recuperar la conexión y al volver a la app     |
| `offline/models.test.ts`, `offline/packs.test.ts`                                     | Descarga con SHA-256, manifiesto local, caché con límite, paquetes (contenido y modelo comprobados, sin espacio, formato más nuevo, actualización solo de lo que cambió, borrado que respeta la caché)                                                    |
| `features/anatomy/`                                                                   | Atlas, búsqueda y fichas con y sin conexión                                                                                                                                                                                                               |
| `features/viewer/`                                                                    | Visor con una WebView simulada que habla el protocolo: carga, selección, capas, recarga tras el cierre del proceso web, modelo descargado o en caché                                                                                                      |
| `features/learning/`                                                                  | Pestaña Aprender y reproductor: paso guardado o pendiente, escena de cada paso, lo que falta en el modelo, progreso a la cola, sin sesión y sin conexión, la actividad pedida con la sesión, la muestra de una actividad Plus y los casos Plus sin compra |
| `features/assessments/`                                                               | Intento: opción múltiple en práctica, identificación tocando el modelo, spotter con estación y tiempo, resultados                                                                                                                                         |
| `features/downloads/`, `features/account/`, `features/progress/`                      | Descargas (al día, actualizar, sin espacio, borrar, sin conexión, retirado, caché), estado de la sincronización, aviso antes de cerrar sesión, el plan y su origen sin vender nada, ajustes y progreso                                                    |

**En Android e iOS** ([ADR 0044](decisions/0044-pruebas-de-la-app-en-android-e-ios.md)). El
flujo de CI «App móvil (Android e iOS)» compila la variante de pruebas y ejecuta los flujos de
Maestro de `apps/mobile/e2e/flows`: pestañas, atlas y ficha, visor táctil con el modelo
FICTICIO y con el cuerpo real, registro y recorrido guiado, descargas, sin servidor y
reconexión. Mide la memoria con el visor abierto. Los resultados (resumen, capturas, JUnit y
registros) quedan en la ejecución. Al cerrar la Fase 7 pasan los 8 flujos en las dos
plataformas ([informe](reports/PHASE_7_REPORT.md)).

### Extremo a extremo (`tests/e2e`)

1. La portada carga y el estado del sistema consulta el backend real.
2. El tema y el idioma se aplican y se recuerdan al recargar.
3. Recorrido de la cuenta: registro con aviso de verificación, sesión que sobrevive a la
   recarga sin JWT en el almacenamiento, atributos de la cookie y del indicador de sesión (que
   se borran al cerrarla), **verificación del correo con
   el enlace recibido**, cierre de sesión, **contraseña olvidada con el enlace recibido**,
   redirección con `?next=`, la contraseña anterior ya no sirve e inicio de sesión con la
   nueva. Los enlaces se leen del buzón de desarrollo (`support/mail.ts`): en desarrollo,
   Django guarda cada correo en `apps/backend/tmp/emails`, que Docker Compose monta desde el
   repositorio.
4. Los catálogos anatómicos son públicos y proceden de la base de datos (a través del proxy
   de la web).
5. Solo se sirve contenido publicado; los 404 siguen el formato uniforme; reportar exige
   una cuenta.
6. **Visor 3D** con WebGL real:
   - carga primero el nivel LOW (decodificador Draco propio) y después el HIGH;
   - un clic en el modelo selecciona la piel y, tras retirar dos capas y volver a encuadrar
     (la ficha abierta estrecha el lienzo), el mismo punto selecciona el músculo A;
   - relaciones resaltadas, plano sagital, todas las etiquetas y restablecer;
   - búsqueda y selección desde la lista, y métricas sin errores de renderizado.
7. Con calidad baja solo se descarga el nivel LOW.
8. **Primera demostración funcional** (`specs/first-demo.spec.ts`): los 13 pasos de la
   sección 25 como `test.step` numerados: abrir la aplicación; ir del atlas a «Miembro
   superior» y «Brazo» y abrir su modelo; rotar y acercar o alejar (rueda y barra rápida;
   se comprueba que la imagen cambia); seleccionar el músculo con un clic tras la disección;
   resaltarlo (lista, etiqueta y anuncio); su ficha compacta (origen con su accidente,
   inserción, acción, inervación, irrigación, compartimento, variaciones, función, aplicación
   clínica y bibliografía); ocultarlo y comprobar que el mismo clic llega al hueso; elegir el
   nervio en el árbol anatómico; su trayecto y «Ver el recorrido»; los dos músculos que inerva
   y su resaltado; las relaciones en el modelo; y desactivar y activar la capa de nervios.
9. Del buscador global a la ficha completa del nervio y de la ficha al visor con la
   estructura seleccionada (`?estructura=`).
10. **Aprendizaje sin sesión:** catálogo agrupado y filtrado, disección legible sin el visor
    (pasos, lo que se identifica, bibliografía, aviso de que no es un protocolo validado) y
    biblioteca (glosario por letras, imagen servida de verdad con su licencia, bibliografía
    citada y dónde se cita).
11. **Aprendizaje con sesión y WebGL:** la guía de la disección aplica la escena de cada paso
    (la piel aparece retirada en la lista y la imagen del lienzo cambia), refleja `?paso=` y
    completa la actividad; un recorrido empezado se retoma en el paso guardado desde «Mi
    progreso»; el resumen, las estructuras estudiadas, las recomendaciones y «Aprende más» en la
    ficha.
12. **Accesibilidad** (`specs/accessibility.spec.ts`): axe-core con las reglas de WCAG 2.0 y
    2.1 de nivel A y AA en 16 páginas públicas (también la configuración, los planes y la muestra
    de una actividad Plus), la ficha de una estructura y el visor con la guía, en los temas
    oscuro y claro (34 pruebas); con sesión, el panel, «Mi progreso», la configuración, el
    laboratorio, «Mi plan» y el pago simulado (Fase 9); y la plataforma universitaria con
    las tres cuentas FICTICIAS (Fase 8: «Mis cursos», las cuatro pestañas de la administración,
    las cinco del panel docente y la vista del estudiante). Una auditoría automática no sustituye
    la revisión con lectores de pantalla.
13. **Esqueleto real** (`specs/skeleton.spec.ts`): el modelo de BodyParts3D 4.0 se carga con
    su licencia CC BY 4.0 y sin aviso de datos ficticios; un clic en el hueso frontal lo
    selecciona y lo resalta; el clic en el coxal izquierdo indica el lado pulsado; la búsqueda
    selecciona el fémur, que se aísla, se oculta y se vuelve a mostrar; la cámara gira y se
    acerca con el teclado; no hay errores de renderizado; y la ficha completa muestra la
    revisión académica pendiente y el identificador FMA; las articulaciones de FMA del fémur
    (coxal, patela y tibia) y de la tibia (fémur, fíbula y talus) aparecen en sus fichas.
14. **Cuerpo completo** (`specs/body.spec.ts`): el modelo «Cuerpo humano (BodyParts3D 4.0)»
    se carga con calidad baja con sus 1044 estructuras; al quitar la capa «Piel» cambia la
    imagen; la búsqueda abre la ficha completa del oponente del pulgar, cuya inervación (de
    FMA) enlaza con el nervio mediano (que este modelo no tiene: lo modela Z-Anatomy), cuya
    ficha muestra lo que inerva.
15. **Cuerpo de Z-Anatomy** (`specs/z-anatomy.spec.ts`): el modelo «Cuerpo humano (Z-Anatomy)»
    se carga con su licencia CC BY-SA 4.0, su atribución y sus 1492 estructuras; al quitar la
    capa «Músculos» cambia la imagen; el nervio mediano tiene modelo 3D, su descripción y su
    territorio de inervación; y el dorsal ancho, que BodyParts3D no tenía, abre su ficha con la
    revisión académica pendiente.
16. **Cuerpo femenino del HRA** (`specs/hra.spec.ts`): el modelo «Cuerpo femenino (Human
    Reference Atlas)» se carga con su licencia CC BY 4.0, su atribución y sus 523 estructuras; al
    quitar la capa «Piel» cambia la imagen; la búsqueda del útero lista sus partes y el cuerpo del
    útero es impar y de la pelvis; la arteria uterina muestra su origen y lo que irriga (FMA); y
    el ovario, par, abre su ficha con su concepto de FMA y la revisión académica pendiente.
17. **Laboratorio de evaluación** (`specs/assessments.spec.ts`): sin sesión se ven las
    evaluaciones publicadas y se pide iniciarla; con sesión, el spotter FICTICIO cronometrado
    (cronómetros del examen y de la estación, respuesta guardada sin corrección, resultado con los
    nombres aceptados de cada estación), una práctica con la anatomía real (corrección con su
    explicación y sus fuentes), las estadísticas y el caso clínico FICTICIO (la página no adelanta
    las respuestas; al resolverlo, la explicación y la ficha). Como las preguntas se sortean, las
    comprobaciones no dependen de cuál salga. La auditoría de accesibilidad recorre el
    laboratorio, una pregunta corregida y las estadísticas.
18. **Plataforma universitaria** (`specs/university.spec.ts`, Fase 8): con la institución
    FICTICIA, la administración invita a un docente; el docente se registra, verifica su correo
    (enlace del buzón de desarrollo), encuentra la invitación (el correo enlaza con
    `/app/invitations`) y la acepta; crea un curso, un módulo, una actividad y una evaluación del
    curso, lo activa y lee el código; un estudiante nuevo entra con el código en minúsculas, hace
    la evaluación y vuelve al curso con su intento contado; el docente ve la fila del estudiante
    en las calificaciones y descarga el CSV con su correo; y la administración ve el curso en las
    estadísticas agregadas.
19. **Modelo de negocio** (`specs/billing.spec.ts`, Fase 9): sin sesión, la lección FICTICIA
    del plan Plus es una muestra (sin pasos, con sus estructuras clave gratuitas) y los planes no
    tienen precio; una cuenta nueva (Free) la sigue viendo bloqueada; el pago **simulado**
    correcto activa Plus («Mi plan» con la renovación); la lección se abre entera; y cancelar
    mantiene Plus hasta el final del periodo y se puede deshacer.

`tests/e2e/support/viewer.ts` reúne las utilidades del visor que comparten las
especificaciones: el punto de pantalla de una coordenada del modelo en la vista anterior,
volver a encuadrar, esperar a que la imagen del lienzo se estabilice o cambie y localizar
estructuras. Las capturas se comparan píxel a píxel (`support/png.ts`) con una tolerancia de 2
unidades por canal, el ruido de composición observado en GitHub. Si la imagen no se estabiliza
o no cambia, el error describe qué píxeles cambian, si el lienzo cambió de tamaño, si WebGL
siguió pintando y qué texto había encima.

Las pruebas del visor necesitan los datos ficticios (`seed_fictitious_content`); las de la
plataforma universitaria, la institución FICTICIA (`seed_fictitious_institution --password`, después); la del
esqueleto real (`specs/skeleton.spec.ts`), el esqueleto de BodyParts3D 4.0
(`import_bodyparts3d_skeleton`); la del cuerpo completo (`specs/body.spec.ts`), el cuerpo
(`import_bodyparts3d_body`); la de Z-Anatomy (`specs/z-anatomy.spec.ts`), su cuerpo
(`import_z_anatomy`, después del de BodyParts3D); la del HRA (`specs/hra.spec.ts`), su cuerpo
(`import_hra`, después de Z-Anatomy); y todas, las relaciones de FMA
(`import_fma_relations`, al final): la CI crea todo antes de las E2E. La prueba del esqueleto
hace clic en puntos de la superficie calculados con la geometría del nivel HIGH
(`support/skeleton.ts`); si se regenera el modelo, hay que recalcularlos. Playwright arranca Chromium con WebGL por software (SwiftShader:
`--use-angle=swiftshader --enable-unsafe-swiftshader`), que funciona en máquinas sin GPU.

## Cómo ejecutarlas

```bash
# Backend (stack de Docker en marcha)
docker compose exec backend pytest --cov

# Datos ficticios para probar la API y la administración a mano (solo desarrollo)
docker compose exec backend python manage.py seed_fictitious_content

# Web y cliente de la API
pnpm test
pnpm --filter @anatomy-lab/web test:coverage

# Núcleo del visor y herramientas de activos
pnpm --filter @anatomy-lab/viewer-core test:coverage
pnpm --filter @anatomy-lab/asset-tools test

# App móvil (sin el stack)
pnpm --filter @anatomy-lab/mobile test
pnpm --filter @anatomy-lab/anatomy-domain test:coverage
pnpm --filter @anatomy-lab/viewer-bridge test:coverage

# E2E (stack levantado, datos ficticios y esqueleto real creados; instalar el navegador una vez)
docker compose exec backend python manage.py seed_fictitious_content
docker compose exec backend python manage.py seed_fictitious_institution --password Ficticia-Segura-2026!
docker compose exec backend python manage.py import_bodyparts3d_skeleton --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_bodyparts3d_body --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_z_anatomy --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_hra --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_fma_relations --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
pnpm --filter @anatomy-lab/e2e browsers:install
pnpm e2e
```

Variables de las E2E: `E2E_BASE_URL` (por defecto `http://localhost:5173`),
`E2E_CHROMIUM_EXECUTABLE` (navegador ya instalado, opcional), `E2E_BROWSERS` (navegadores
separados por comas: `chromium`, `firefox`, `webkit`; por defecto solo `chromium`),
`E2E_MAIL_DIR` (buzón de desarrollo; por defecto `apps/backend/tmp/emails`) y
`E2E_IGNORE_HTTPS_ERRORS=1` (acepta la CA local de Caddy al probar la demostración por HTTPS) y
`E2E_FAIL_ON_CSP=1` (cada prueba falla si la página infringe la Content-Security-Policy: un
evento `securitypolicyviolation`, un aviso de CSP en la consola o un `<style>` añadido a la
página). Una sola excepción, exacta: en WebKit, Playwright inserta `<style>body {}</style>`
antes de cada captura para sincronizar las animaciones y WebKit le aplica la CSP de la página;
el guardián cuenta esos estilos con un MutationObserver y solo disculpa ese mismo número de
estilos en línea bloqueados (`tests/e2e/support/fixtures.ts`).

**Web de producción con su CSP** (Fase 10): con el stack de desarrollo en marcha, se construye
la imagen web, se pone delante del mismo backend y se prueba con la CSP vigilada:

```bash
docker build --target production -f infrastructure/docker/web/Dockerfile -t anatomy-lab-3d/web:prod .
```

```bash
docker run -d --name web-produccion --network anatomy-lab-3d_default -e BACKEND_UPSTREAM=backend:8000 -v "$PWD/apps/web/dev-assets:/usr/share/nginx/html/dev-assets:ro" -p 8080:8080 anatomy-lab-3d/web:prod
```

```bash
E2E_BASE_URL=http://localhost:8080 E2E_FAIL_ON_CSP=1 pnpm --filter @anatomy-lab/e2e exec playwright test specs/viewer.spec.ts specs/accessibility.spec.ts
```

**Navegadores** (decisión del responsable del 13-12-2026): en local se prueba con Chromium; la
CI de GitHub Actions ejecuta las mismas E2E en Chromium, Firefox y WebKit, cada uno en su
trabajo (`E2E chromium`, `E2E firefox`, `E2E webkit`). Firefox arranca con
`webgl.force-enabled` para tener WebGL sin GPU. En el entorno de desarrollo en la nube no se
pueden descargar Firefox ni WebKit (el proxy bloquea la descarga de Playwright): ahí solo se
prueba Chromium. Las E2E de la cuenta hacen seis peticiones
de cuenta: en desarrollo el límite es de 30 por minuto, así que se pueden repetir seguidas.

En un clon nuevo, instala las dependencias en el anfitrión (`pnpm install`) **antes** del
primer `docker compose up`: ver la limitación 2 de la [integración continua](#limitaciones-conocidas).

## Integración continua

`.github/workflows/ci.yml` se ejecuta en cada push a `main`, en cada pull request y bajo
demanda. Un push nuevo a la misma rama cancela la ejecución en curso.

| Trabajo      | Pasos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend      | PostgreSQL 17 y Redis 7 como servicios; Ruff (lint y formato); `check --fail-level WARNING`; migraciones pendientes; pytest con cobertura; esquema OpenAPI sin cambios pendientes                                                                                                                                                                                                                                                                                                                   |
| Frontend     | Formato, lint, tipos, tipos de la API sin cambios pendientes, pruebas con cobertura de la web y del núcleo del visor, pruebas del cliente de la API y de las herramientas de activos, build y **presupuesto de tamaño de la web** (Fase 10)                                                                                                                                                                                                                                                         |
| E2E          | Tras los dos anteriores: dependencias de las E2E y el navegador en el anfitrión, `docker compose up --build --wait`, datos ficticios y reales, comprobación de que Vite sirve los módulos de la web, Playwright con WebGL por software; después, la **imagen web de producción** delante del mismo backend y 45 pruebas (6 especificaciones) con la CSP vigilada; en Chromium, la **copia cifrada de la base de datos y su restauración** en otra vacía (ADR 0054); registros y artefactos si falla |
| Producción   | Tras backend y frontend (Fase 10): las dos imágenes de producción, el compose de producción con secretos ficticios de un solo uso, migraciones como paso aparte, servicios sanos, prueba de humo (`smoke-test.sh`), latido de las tareas periódicas y `check --deploy` dentro de la imagen                                                                                                                                                                                                          |
| Demostración | Tras backend y frontend (ADR 0055): el instalador de un comando como en un servidor (imágenes, secretos, Caddy con la CA local para `localhost`, migraciones, datos y prueba de humo por HTTPS), E2E en Chromium por HTTPS con la CSP vigilada (visor con los modelos reales desde `/modelos/`, aprendizaje y pago simulado) y el reinicio nocturno desde la instantánea                                                                                                                            |
| Seguridad    | Fase 10: gitleaks sobre todo el historial, shellcheck de todos los scripts de shell, pip-audit de las dependencias de Python y `pnpm audit --prod --audit-level high`                                                                                                                                                                                                                                                                                                                               |

`.github/workflows/mobile.yml` («App móvil (Android e iOS)», ADR 0044) se ejecuta en las pull
requests que tocan la app, el backend o los paquetes, y en `main`:

| Trabajo          | Pasos                                                                                                                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android          | PostgreSQL y Redis como servicios, backend con datos FICTICIOS y BodyParts3D, `expo prebuild`, APK release x86_64, emulador API 35 con KVM, flujos de Maestro, memoria y artefactos                                     |
| iOS (`macos-26`) | PostgreSQL y Redis de Homebrew, el mismo backend, la Xcode estable más reciente, `expo prebuild` con los pods, Release para el simulador con firma ad hoc, simulador de iPhone, flujos de Maestro, memoria y artefactos |

Si algo falla, el trabajo E2E vuelca los registros de `web` y `backend` en su propio registro
(se leen sin descargar los artefactos) y cada prueba imprime los errores del navegador: consola,
excepciones, peticiones fallidas y respuestas HTTP de error (`tests/e2e/support/fixtures.ts`).

### Primeras ejecuciones en GitHub

La CI se ejecutó por primera vez en GitHub en la pull request
[alejgch5/anatomy-lab-3d#1](https://github.com/alejgch5/anatomy-lab-3d/pull/1) (9-12-2026),
abierta con autorización del responsable para ese fin y sin fusión automática. Destapó tres
fallos que no aparecían en local:

| Fallo                                                                                                                  | Causa                                                                                                                     | Corrección                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend: la regeneración del modelo ficticio no daba los mismos bytes                                                 | Los GLB se habían generado con Node 22, y la CI usa Node 24 (`.nvmrc`): otra versión de V8 puede producir bytes distintos | GLB regenerados con Node 24; la prueba de bytes idénticos solo se exige con la versión de `.nvmrc`                                                                                                              |
| E2E: la web no arrancaba (404 en `/@vite/client`) y fallaban todas las pruebas con navegador; las de la API sí pasaban | Ver el párrafo siguiente                                                                                                  | Las dependencias del anfitrión se instalan antes de `docker compose up`, un paso comprueba que Vite sirve `/@vite/client` y `/src/main.tsx`, y la comprobación de salud del contenedor web pide `/@vite/client` |
| E2E: dos pruebas del visor agotaban la espera de imagen estable (15 s)                                                 | Ver «Por qué la imagen no se estabilizaba»                                                                                | Las capturas se comparan con una tolerancia de 2 unidades por canal, también al esperar un cambio; si la imagen no se estabiliza, el error describe qué cambia                                                  |

**Por qué la web perdía sus dependencias.** El contenedor web monta el repositorio y, encima,
volúmenes propios para cada `node_modules`. En un clon nuevo esas carpetas no existen, así que
Docker las crea vacías y de root como puntos de montaje. En GitHub, `pnpm install` corre en el
anfitrión con el usuario `runner`: no puede escribir en esas carpetas y las reemplaza por otras
suyas. Al retirar un directorio que es punto de montaje en otro espacio de nombres, Linux
desmonta ese montaje, y el contenedor pasa a ver el `node_modules` del anfitrión, que solo tiene
las dependencias de las E2E. Vite, ya en marcha, no encuentra entonces su cliente
(`vite/dist/client`) y responde 404 a las peticiones de script del navegador. Las peticiones a
la API, que atraviesan el proxy de Vite, seguían respondiendo. En local no ocurría porque
`node_modules` ya existía en el anfitrión antes de levantar el stack.

Se reprodujo en este entorno con el `docker-compose.yml` real, un clon nuevo y un usuario sin
privilegios en el orden anterior de la CI. Una prueba en un contenedor mínimo confirmó que
retirar el punto de montaje en el anfitrión desmonta el volumen dentro del contenedor, y que
reiniciar el contenedor vuelve a montarlo. Con el orden corregido, las 9 pruebas E2E pasan en
esas mismas condiciones.

**Por qué la imagen no se estabilizaba.** Con la web ya arrancando, dos pruebas del visor
agotaban `stableCanvas`, que esperaba dos capturas seguidas idénticas byte a byte. En local no
se reproducía: ni con el navegador limitado a un núcleo, ni con el modo _headless shell_, ni con
una ventana más baja. Hay que tener en cuenta que en local se usó el Chromium 158 preinstalado,
y la CI usa el que instala Playwright 1.65.2 (Chromium 159.0.8154.6). Los artefactos de la CI no
se pueden descargar desde el entorno de desarrollo, así que el error pasó a describir los
cambios en el propio registro del trabajo. En las tres paradas, el cambio entre capturas era
siempre el mismo: **un único píxel, que variaba en 1 unidad, sin ningún borrado WebGL entre
capturas** (el visor no volvía a pintar). El píxel cae en la zona donde el texto de la licencia
se superpone al lienzo, según la maquetación medida en local. La escena estaba quieta y la
diferencia venía de la composición de la página.

### Pull request de las Fases 1 a 4

Con las correcciones anteriores, la CI de la pull request
[alejgch5/anatomy-lab-3d#1](https://github.com/alejgch5/anatomy-lab-3d/pull/1) pasó entera
(Backend, Frontend y E2E) sobre el commit `77735ab`, en la ejecución 48327768139. Con la
autorización del responsable se fusionó en `main` con un commit de fusión (`d3838c7`). La
Fase 5 se desarrolla en la misma rama, reiniciada desde `main`, y se abre otra pull request
solo para la CI, sin fusión automática.

### Limitaciones conocidas

1. **Vite responde con `index.html` a las rutas que no encuentra.** Si una petición no lleva la
   cabecera `Sec-Fetch-Dest: script`, que el navegador sí envía, obtiene un 200 aunque el
   módulo falte. Las comprobaciones de la CI y del contenedor web envían esa cabecera.
2. **Desarrollo local:** el mismo fallo aparece en Linux si se ejecuta `pnpm install` en el
   anfitrión después del primer `docker compose up` de un clon nuevo, o si se borra
   `node_modules` con el stack en marcha. Se arregla con `docker compose restart web`
   ([Modo A](setup/LOCAL_DEVELOPMENT.md#5-modo-a-todo-en-docker-recomendado)). Comprobado en
   Linux con Docker Engine; no se ha comprobado en Docker Desktop (Windows, macOS) ni en WSL.
3. **WebGL por software:** las E2E usan SwiftShader. La CI no mide rendimiento: los objetivos
   del [ADR 0027](decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md) exigen
   dispositivos reales.
4. **Navegadores:** en local solo Chromium (el entorno en la nube no puede descargar Firefox
   ni WebKit). En la CI, los tres; Firefox se abre con ventana sobre Xvfb porque, sin
   interfaz, no encuentra un controlador GL en el ejecutor (ADR 0035).
   **Firefox y axe:** Firefox 159 (el de Playwright 1.65) cierra su proceso de contenido
   (SIGSEGV) al leer `element.ariaLabelledByElements` de la `<section aria-labelledby>` de
   `/learning`, y axe-core 4.14 resuelve las referencias ARIA con esa API de reflexión de
   elementos. Un diagnóstico en la CI lo localizó: ejecutó cada regla por separado y bajó por
   el DOM (lo provocan las cinco reglas que calculan el nombre accesible de esa sección) y
   después leyó la propiedad sola, que también lo cierra; la misma lectura en el atlas, en la
   biblioteca o en secciones nuevas funciona. Solo en Firefox, `accessibility.spec.ts` quita
   esa API de la página antes de cargarla: la aplicación no la usa y axe resuelve las mismas
   referencias desde los atributos, como en los navegadores que no la tienen, así que la
   auditoría comprueba lo mismo (sin la API, `/learning` pasa con 0 infracciones). No se
   desactiva ninguna prueba ni ninguna regla; se puede retirar cuando una versión de Firefox o
   de axe lo corrija.
5. **Modelo ficticio:** con una versión de Node distinta de la de `.nvmrc`, la prueba de
   regeneración idéntica se omite (las demás pruebas del modelo se ejecutan igual).
6. **Imágenes de desarrollo:** el trabajo E2E construye las imágenes de Docker de desarrollo.
   La CI no construye imágenes de producción ni despliega nada.
7. **Tolerancia de las capturas:** las esperas del lienzo ignoran diferencias de hasta 2
   unidades por canal. Un cambio real de la escena que no alterase ningún píxel en más de 2
   unidades no se detectaría. Las comprobaciones actuales (girar, acercar, trayecto, músculos
   inervados y capas) la superan: las 9 pruebas pasan en local con la tolerancia.

8. **App en el emulador y el simulador** (ADR 0044). El emulador de Android dibuja por software
   y el simulador de iOS usa la memoria del Mac. Las cifras de memoria sirven para comparar
   ejecuciones, no como límite de un dispositivo.
   - Los artefactos de GitHub Actions (capturas y registros completos) no se descargan desde el
     entorno de desarrollo en la nube: el proxy no permite su almacenamiento. Se revisan en la
     propia ejecución.
   - Por eso los scripts escriben en el registro del trabajo lo necesario para diagnosticar.

## Rendimiento

Fase 10. Lo que vigila la CI y las líneas base medidas el 22-12-2026 (el visor 3D tiene sus
propias mediciones en [performance](performance/MEASUREMENT_PROTOCOL.md) y en los informes de
las Fases 3 y 6).

- **Consultas SQL** (`tests/core/test_query_budget.py`): los endpoints públicos hacen de 0 a 4
  consultas y los del curso de 10 a 20; ninguno crece con los resultados, los módulos o los
  elementos. Se comprobó que la prueba detecta una consulta N+1 introducida a propósito (27 → 45
  consultas al crecer el curso).
- **Tamaño de la web** (`pnpm --filter @anatomy-lab/web size`, en gzip, tras el build):

  | Parte                                           | Medido    | Límite  |
  | ----------------------------------------------- | --------- | ------- |
  | Primera visita (JavaScript de entrada y CSS)    | 195,5 KiB | 215 KiB |
  | Visor 3D (fragmento que se descarga al abrirlo) | 307,6 KiB | 340 KiB |
  | JavaScript total                                | 508,0 KiB | 560 KiB |

- **Lighthouse 12** (móvil simulado, imagen web de producción delante del backend de
  desarrollo, Chromium 1243):

  | Página      | Rendimiento | Accesibilidad | Buenas prácticas | SEO      | FCP   | LCP   | TBT    | CLS       |
  | ----------- | ----------- | ------------- | ---------------- | -------- | ----- | ----- | ------ | --------- |
  | `/`         | 96          | 100           | 100 (antes 96)   | 100 (91) | 2,1 s | 2,3 s | 80 ms  | 0         |
  | `/atlas`    | 96          | 100           | 100 (96)         | 100 (91) | 2,1 s | 2,1 s | 50 ms  | 0,076     |
  | `/learning` | 94          | 100           | 100 (96)         | 100 (91) | 2,2 s | 2,6 s | 110 ms | 0         |
  | `/plans`    | 96 (87)     | 100           | 100 (96)         | 100 (91) | 2,2 s | 2,2 s | 90 ms  | 0 (0,192) |

  Entre paréntesis, la primera medición. Se corrigieron el `401` de la web sin sesión (consola),
  `robots.txt` (se servía `index.html`) y el salto del pie en `/plans` mientras cargan los planes.

- **Carga de la API** (`scripts/perf/load_test.py`, rutas públicas con el contenido real de
  2427 estructuras, compose de producción con 8 procesos de Gunicorn; todo, también el generador
  de carga, en la misma máquina de 4 vCPU, con los límites de peticiones subidos solo para la
  medición):

  | Conexiones | Peticiones/s | p50    | p95    | p99    | Errores |
  | ---------- | ------------ | ------ | ------ | ------ | ------- |
  | 8          | 307          | 23 ms  | 58 ms  | 80 ms  | 0       |
  | 32         | 209          | 110 ms | 410 ms | 625 ms | 0       |

  Con 32 conexiones el servidor ya está saturado (la latencia crece y el rendimiento baja). Es
  una línea base para dimensionar, no una prueba con tráfico real.

## Pendientes y propuestas

| Pendiente                                                                                                                                                                               | Fase                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Regresión visual de escenas 3D con imágenes de referencia: el ruido de composición entre versiones de Chromium (ver arriba) exige generar las referencias en el mismo entorno que la CI | Por decidir (propuesta: con la imagen oficial de Playwright en la CI) |
| Revisión con lectores de pantalla (NVDA, VoiceOver) y con usuarios; axe ya cubre lo automático (Fase 5)                                                                                 | Antes del lanzamiento                                                 |
| Mediciones de rendimiento en dispositivos reales ([protocolo](performance/MEASUREMENT_PROTOCOL.md))                                                                                     | Faltan los dispositivos                                               |
| Medir la app en dispositivos reales (memoria y FPS): el emulador y el simulador solo detectan regresiones (ADR 0044)                                                                    | Faltan los dispositivos de referencia                                 |
| Prueba de carga en _staging_ con el proveedor elegido (la línea base local está en [Rendimiento](#rendimiento))                                                                         | Al desplegar                                                          |
| Ejecutar `scripts/verify-environment.ps1` en Windows 11                                                                                                                                 | Cierre de la Fase 1 (equipo)                                          |
