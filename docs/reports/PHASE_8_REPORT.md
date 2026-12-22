# Informe de la Fase 8: Universidades

> Fecha: 22 de diciembre de 2026. Entregable del documento maestro: **plataforma universitaria**
> («Docentes. Instituciones. Grupos. Cursos. Evaluaciones institucionales»). El responsable
> autorizó la fase el 22-12-2026. Estructura según la metodología obligatoria (sección 23).
>
> **Estado: terminada.** La plataforma funciona de principio a fin con la institución FICTICIA de
> desarrollo: la administración invita, el profesorado crea y gestiona cursos con evaluaciones, el
> estudiantado entra con un código y el profesorado ve y exporta las calificaciones. Lo prueban el
> backend, la web y una E2E del recorrido completo. La política legal de los datos de estudiantes
> sigue pendiente del responsable y **es necesaria antes de usar datos reales**.

## Resumen

| Requisito (documento maestro)                                                                             | Resultado                                                                                                                                                                                | Detalle  |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Instituciones                                                                                             | **Hecho.** Las crea la administración del sistema; membresías por rol; invitaciones por correo aceptadas con la sesión del correo invitado, ya verificado; dominios de correo opcionales | ADR 0045 |
| Docentes («crear cursos, asignar actividades, gestionar grupos, consultar resultados de sus estudiantes») | **Hecho.** Rol docente por institución; panel docente con contenido, estudiantes y grupos, calificaciones con CSV, estadísticas y ajustes                                                | ADR 0046 |
| Grupos                                                                                                    | **Hecho.** Grupos dentro de cada curso; cada elemento puede ir a uno o varios grupos                                                                                                     | ADR 0046 |
| Cursos (módulo 09: cursos, docentes, estudiantes, grupos, lecciones, actividades)                         | **Hecho.** Borrador, activo o archivado; código para entrar; profesorado; módulos con actividades publicadas (lecciones, recorridos, disecciones y casos)                                | ADR 0046 |
| Evaluaciones institucionales (módulo 09: evaluaciones y calificaciones)                                   | **Hecho.** El motor del laboratorio con alcance de curso: ventana, intentos, grupos y resultados al cerrar el plazo; calificaciones sin nota final ponderada. **No vigiladas**           | ADR 0046 |
| Administración institucional («gestionar usuarios, cursos y grupos; estadísticas institucionales»)        | **Hecho.** Miembros y roles, invitaciones, cursos (los gestiona como el profesorado) y estadísticas agregadas                                                                            | ADR 0047 |
| «Implementar autorización en el backend. No depender exclusivamente de ocultar botones»                   | **Hecho.** Cada petición comprueba el rol en esa institución o curso (`access.py`); la web solo oculta lo que el backend ya prohíbe                                                      | —        |
| Datos de estudiantes                                                                                      | **Hecho en lo técnico** (minimización: el profesorado solo ve su curso; la administración, cifras agregadas). **Pendiente**: la política legal y su jurisdicción                         | ADR 0047 |

## 1. Objetivo

Entregar la plataforma universitaria: instituciones con su administración, docentes, cursos con
grupos, actividades y evaluaciones institucionales, calificaciones y estadísticas, con la
autorización en el backend, sin servicios de pago y con datos FICTICIOS de desarrollo.

## 2. Descripción técnica

- **App `institutions` del backend.** Modelos `Institution`, `Membership` (una fila por rol),
  `Invitation`, `Course`, `CourseGroup`, `Enrollment`, `CourseModule` y `CourseItem`. Casos de
  uso en `membership.py` y `courses.py`, calificaciones y estadísticas en `grades.py` y reglas de
  acceso en `access.py`. Errores con el formato común (`{code, detail, errors?}`) y textos
  traducidos. Auditoría de invitaciones, roles, cursos, grupos, docentes y elementos.
- **Evaluaciones del curso.** No hay un segundo motor: una evaluación del curso es una
  `Assessment` con `scope = COURSE`, fuera del laboratorio público. El intento se empieza desde el
  curso, que aplica la ventana, los intentos, los grupos y la hora de los resultados
  (`results_available_at`). Hasta esa hora la API no devuelve puntuación ni corrección al
  estudiante y el dominio de las estructuras queda aplazado. La tarea periódica
  `assessments.release-results` lo aplica después.
- **API 1.8.0**, compatible: `/api/v1/institutions/` y `/api/v1/courses/`, con límites de
  peticiones propios para invitar (60/h) y para entrar con un código (20/h)
  ([API_SPECIFICATION](../API_SPECIFICATION.md#plataforma-universitaria-fase-8-180)).
- **Web.** «Mis cursos», invitaciones, la vista del estudiante, el panel docente con cinco
  pestañas y la administración institucional con cuatro. Hay componentes nuevos de pestañas
  (patrón WAI-ARIA) y de confirmación en la página para las acciones que no se deshacen. El CSV
  se descarga con el token de la sesión.
- **Datos FICTICIOS.** `seed_fictitious_institution` crea «[FICTICIO] Universidad de Ejemplo»
  con un curso activo (código `ANATEJEM`), grupos, módulos, actividades, una evaluación del
  curso y tres cuentas. Necesita el contenido FICTICIO y nunca se ejecuta en producción.

## 3. Archivos creados

- `apps/backend/apps/institutions/`: modelos, casos de uso, acceso, calificaciones, correos y
  tareas, administración, API (`api/`, `urls/`), plantillas del correo de invitación, migración
  `0001_initial` y el comando `seed_fictitious_institution`.
- `apps/backend/apps/assessments/tasks.py` y la migración `0003_course_scope_and_deferred_results`.
- `apps/backend/tests/institutions/`: seis archivos de pruebas y sus factorías.
- `apps/web/src/features/courses/` (páginas, componentes, hooks de la API, claves de caché,
  textos y pruebas) y `apps/web/src/features/institutions/`.
- `apps/web/src/components/ui/Tabs.tsx` y `ConfirmButton.tsx`;
  `apps/web/src/i18n/messages/courses.{es,en}.ts`; `apps/web/src/test/courses.ts`.
- `tests/e2e/specs/university.spec.ts`.
- ADR 0045, 0046 y 0047; este informe.

## 4. Archivos modificados

- Backend: `assessments` (alcance, resultados al cierre, referencia al curso en el intento,
  administración solo de las públicas), `config/api_v1.py`, ajustes (aplicación, límites,
  tarea periódica, nombres de los enumerados del esquema), traducciones y `--reset` de
  `seed_fictitious_content` (borra antes las instituciones ficticias).
- Contrato: `packages/api-client/openapi/schema.yaml`, los tipos generados y sus alias.
- Web: rutas, navegación («Mis cursos»), panel, resultados del intento (espera de los
  resultados al cierre y vuelta al curso), avance de los cursos tras cada intento, variante de
  botón `danger` con contraste AA, insignia de desarrollo.
- Compartido: la fábrica de intentos de prueba (`packages/anatomy-domain`).
- E2E: auditoría de accesibilidad de las páginas nuevas y el buzón de desarrollo (enlaces sin
  token).
- CI: `seed_fictitious_institution` antes de las E2E.
- Documentación: ver el apartado 13.

## 5. Dependencias

Ninguna nueva, ni en el backend ni en la web. Ningún servicio de pago: los correos de las
invitaciones usan el mismo adaptador que los de la cuenta (archivos en desarrollo; Resend cuando
el responsable cree la cuenta).

## 6. Comandos exactos

```bash
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_fictitious_content
docker compose exec backend python manage.py seed_fictitious_institution   # --password, --reset
docker compose exec backend pytest tests/institutions
pnpm --filter @anatomy-lab/web test -- src/features/courses src/features/institutions
pnpm --filter @anatomy-lab/e2e exec playwright test specs/university.spec.ts
```

## 7. Código

Documentado en los módulos, en los ADR 0045 a 0047 y en
[API_SPECIFICATION](../API_SPECIFICATION.md#plataforma-universitaria-fase-8-180) y
[DATABASE](../DATABASE.md#esquema-de-la-fase-8-instituciones-y-cursos).

## 8. Funcionamiento

1. La administración del sistema crea la institución en la administración de Django y nombra
   su administración.
2. La administración institucional invita por correo a docentes y estudiantes. Cada invitación
   caduca a los 14 días y se acepta en `/app/invitations` con la sesión de ese correo, ya
   verificado.
3. Un docente crea un curso, que empieza como borrador. Añade módulos con actividades publicadas
   y evaluaciones del curso, con su ventana, sus intentos, sus grupos y cuándo se ven los
   resultados. Después lo activa y comparte el código.
4. Cada estudiante entra con el código, ve el contenido de su grupo y su avance, y hace las
   evaluaciones. Puede salir del curso, y entonces el profesorado deja de ver su trabajo.
5. El profesorado ve las calificaciones (estudiantes por elementos), las descarga en CSV y
   consulta las estadísticas del curso: por elemento, por tipo de pregunta, por sistema, por
   región y los errores frecuentes.
6. La administración ve las cifras agregadas de la institución, sin el trabajo individual.

## 9. Pruebas

| Suite                                  | Resultado al cerrar la fase                                                             |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| Backend                                | 480 pruebas (61 nuevas), 97,36 % de cobertura (CI)                                      |
| Web                                    | 271 pruebas (31 nuevas), 96,52 % de sentencias y 86,7 % de ramas (CI)                   |
| Núcleo del visor, dominio, puente, API | 105, 15, 24 y 3 pruebas, sin cambios                                                    |
| App móvil                              | 118 pruebas; la fase no la cambia (comprobación de tipos en verde)                      |
| E2E de la web                          | 50 por navegador (2 nuevas: el recorrido universitario y su auditoría de accesibilidad) |

Comprobado también en local con Chromium sobre Docker Compose: `university.spec.ts`, la
auditoría nueva (sin infracciones de WCAG A y AA en las once vistas nuevas) y las E2E de la
cuenta, la portada y el aprendizaje.

## 10. Resultado esperado

Una plataforma en la que una universidad organiza su docencia sobre el contenido anatómico de
ANATOMY LAB 3D, con roles claros, datos de estudiantes minimizados y autorización comprobada en
el servidor.

## 11. Posibles errores

- **Invitaciones.** Si el correo no está verificado, la persona no ve la invitación
  (`email_not_verified`). Las caducadas, anuladas o ya respondidas responden
  `invitation_closed`.
- **Código del curso.**
  - Un código inexistente responde `invalid_code`.
  - Si el profesorado lo cerró, `joining_closed`; si el curso no está activo,
    `course_not_active`.
  - Con dominios de correo, `email_domain`.
  - Más de 20 intentos por hora responden `429`.
- **Evaluaciones del curso.** Pueden responder `not_open_yet`, `closed`, `no_attempts_left` o
  `not_for_your_group`. Con intentos ya hechos no se cambian sus preguntas (`has_attempts`).
  Sin contenido suficiente para generarlas, `not_enough_content`.
- **Gestión.** No se puede quitar al último docente de un curso (`last_teacher`) ni dejar una
  institución sin administración (`last_admin`).

## 12. Cómo verificar que funciona

- **En la CI**, la E2E `university.spec.ts` recorre la invitación, el curso, el estudiante y las
  calificaciones en Chromium, Firefox y WebKit.
- **En local**, con los dos comandos de datos ficticios (apartado 6):
  1. Entra como `admin.universidad@example.com` y ve a «Mis cursos» → «Administrar».
  2. Entra como `docente.universidad@example.com`: verás el panel del curso
     «[FICTICIO] Anatomía del miembro superior».
  3. Entra como `estudiante.universidad@example.com`: verás su vista del curso.

## 13. Documentación actualizada

- ADR 0045, 0046 y 0047, y la nota del ADR 0040.
- API_SPECIFICATION (1.8.0), DATABASE, ARCHITECTURE, SECURITY y TESTING.
- LOCAL_DEVELOPMENT, ROADMAP, PROJECT_MASTER, CHANGELOG y README.

## Ejecuciones de la CI

| Commit    | Ejecución   | Resultado                                                                                                                                                        |
| --------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2bea00` | 50974986596 | Backend en verde. El frontend falló: la fábrica de intentos de prueba compartida no tenía el campo nuevo `results_available_at` (corregido en `c3372a5`)         |
| `11b3dda` | 50980947127 | **Todo en verde**: backend (480 pruebas, 97,36 %), frontend (web 271 pruebas) y E2E en Chromium, Firefox y WebKit (50 de 50 en cada uno, también las dos nuevas) |

App móvil en `11b3dda` (ejecución 50980947051): **Android, 8 de 8 flujos de Maestro**. GitHub
canceló el trabajo de iOS sin empezarlo por falta de ejecutores de macOS («not acquired by
Runner … capacity constraints»), como en la Fase 7.

## Hallazgos

Corregidos durante la fase:

- **Contrato.** El esquema OpenAPI describía la lista de miembros como una lista simple, pero
  la API la devuelve paginada. Ahora el esquema la describe paginada.
- **Correo verificado.** La web miraba `email_verified` en el usuario guardado al iniciar
  sesión, que no cambia al verificar el correo. Por eso ocultaba las invitaciones recién
  verificadas. Ahora usa el usuario actual de la API. Lo detectó la E2E.
- **Avance del curso.** Al volver al curso después de un intento, el avance seguía en caché
  (30 s) y el intento figuraba aún «en curso». Ahora se vuelve a pedir al contestar o terminar.
  Lo detectó la E2E.
- **Texto.** El mejor resultado mostraba el porcentaje con dos «%».
- **Descarga.** La URL del CSV se liberaba en el acto, lo que en algunos navegadores cancela la
  descarga.
- **Accesibilidad.** Un `aria-label` en un párrafo es un atributo prohibido para axe.

Observado:

- **Prueba inestable.** Una prueba existente de la web (casos clínicos) falló una vez en local,
  con la suite completa y la cobertura activadas. Pasó sola y en las dos ejecuciones completas
  siguientes, también en la CI. Parece sensible a la carga; si se repite, habrá que ampliar su
  espera.

## Cambios de plan y decisiones

- Las evaluaciones del curso reutilizan el motor del laboratorio con un alcance, en vez de crear
  otro (ADR 0046).
- Las invitaciones no llevan token: se aceptan con la sesión del correo invitado (ADR 0045).
- **Fuera de esta fase**, documentado en el ADR 0046:
  - notificaciones (más allá del correo de la invitación);
  - foros e integración LTI;
  - exámenes vigilados;
  - «Mis cursos» en la app móvil. La app sigue funcionando y los estudiantes hacen allí las
    actividades, pero los cursos se gestionan y se siguen en la web.

## Propuestas pendientes de confirmación por el revisor académico

Ninguna nueva: los cursos agrupan contenido ya publicado, con sus marcas de revisión pendiente y
de datos FICTICIOS.

## Decisiones pendientes del responsable del proyecto

- **Antes de usar datos reales de estudiantes:**
  - jurisdicción y política de privacidad (bases jurídicas, plazos de conservación, derechos,
    encargo de tratamiento con cada universidad), según el ADR 0047;
  - cómo se da de alta a una universidad real (hoy, la administración del sistema en la
    administración de Django).
- Para exámenes con nota: aceptar que no hay vigilancia (recomendación: en el aula, con
  supervisión) o pedir una fase de exámenes vigilados.
- Las pendientes de fases anteriores:
  - persona revisora académica;
  - cuenta y dominio de Resend (los correos de invitación lo necesitan fuera de desarrollo);
  - obligaciones de CC BY-SA 4.0 de Z-Anatomy;
  - cuentas de Apple y Google;
  - dispositivos de referencia, entre otras.
- Autorizar la Fase 9 (monetización).

## Limitaciones de la verificación

- Firefox y WebKit solo se prueban en la CI: este entorno solo tiene Chromium.
- No hay universidades ni estudiantes reales: todo se ha probado con la institución FICTICIA.
- Los correos se comprueban en el buzón de archivos de desarrollo, no con un proveedor real.
- La verificación en Windows 11 de la Fase 1 sigue pendiente del equipo.

## Siguiente paso

Revisión de la fase por el responsable del proyecto, sus decisiones pendientes (sobre todo la
política de datos de estudiantes) y, si procede, autorización de la Fase 9 (monetización).

## Estado de la CI

- CI principal de `11b3dda`: en verde (backend, frontend y E2E en los tres navegadores).
- App móvil: la Fase 8 no cambia la app (solo tipos compartidos, con la comprobación de tipos en
  verde). En `11b3dda`, Android pasó los 8 flujos; iOS no llegó a empezar por falta de ejecutores
  de macOS. El commit de este informe vuelve a lanzar los dos.
