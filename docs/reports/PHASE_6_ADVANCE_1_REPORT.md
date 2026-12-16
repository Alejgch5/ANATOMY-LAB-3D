# Informe de avance 1 de la Fase 6: primera entrega anatómica real (esqueleto)

> Fecha: 14 de diciembre de 2026. Autorización de la Fase 6 y decisiones del responsable del
> proyecto del 13-12-2026. Estructura según la metodología obligatoria (sección 23). Las cifras
> proceden de la última ejecución completa en el entorno de desarrollo (Linux) y de la CI de la
> PR #2. **La Fase 6 sigue abierta:** este avance entrega el esqueleto; los músculos, la
> neuroanatomía y las evaluaciones quedan pendientes.

## Resumen

Criterios de aceptación de la primera entrega anatómica (decisión del 13-12-2026):

| #   | Criterio                                 | Resultado                                                                                                                                                                                                                             | Verificación                                                                        |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1   | Esqueleto 3D real integrado              | **Hecho.** BodyParts3D 4.0: 242 mallas (huesos, 7 pares de cartílagos costales y 23 discos), tres niveles de detalle con Draco, en el visor con su atribución                                                                         | Pruebas del pipeline (tamaño, SHA-256, triángulos, altura, lado), E2E del esqueleto |
| 2   | Huesos individualizados y seleccionables | **Hecho.** 147 estructuras y 242 nodos: clic en el modelo, lista y búsqueda; al pulsar un hueso par, el panel dice el lado                                                                                                            | E2E (clic en el frontal y en el coxal izquierdo), pruebas del núcleo y de la web    |
| 3   | Fichas vinculadas                        | **Hecho.** Cada nodo lleva a la ficha publicada: nombres en español e inglés, tipo, forma, regiones, sistemas, FMA, descripción, citas y estado de la revisión académica                                                              | Pruebas de la importación y de la API, E2E hasta la ficha completa                  |
| 4   | Rotación, zoom, selección y resaltado    | **Hecho**                                                                                                                                                                                                                             | E2E (teclado, clic y cambio de la imagen del lienzo)                                |
| 5   | Ocultar y aislar                         | **Hecho**                                                                                                                                                                                                                             | E2E (aislar y quitar el aislamiento, ocultar y mostrar todo)                        |
| 6   | Relaciones anatómicas consultables       | **Parcial.** Regiones navegables (región principal y secundarias) y sistemas. **Articulaciones: no hechas**, porque no hay una fuente verificable que se pueda usar (ver «Hallazgos»)                                                 | Pruebas de la importación; ficha con «Sin relaciones publicadas»                    |
| 7   | Procedencia y licencia documentadas      | **Hecho.** PRV-0002 verificada de primera mano (CC BY 4.0, Release 4.0, SHA-256, atribución, modificaciones, redistribución); la aprueba un administrador del sistema al importar (en desarrollo y en la CI, la cuenta de desarrollo) | Pruebas de procedencia, registro y licencias                                        |
| 8   | Pruebas automatizadas y mediciones       | **Hecho, con una limitación:** pruebas en todas las capas y mediciones de pesos, carga, memoria, API y raycasting. Los FPS se midieron con WebGL por software, que no vale para los objetivos del ADR 0027                            | [Mediciones](../performance/SKELETON_MEASUREMENTS.md)                               |

Además: **revisión académica progresiva** con rol propio (ADR 0032), **correo con Resend** y
verificación obligatoria al abrir el registro (ADR 0034), **E2E en Chromium, Firefox y WebKit**
en la CI (ADR 0035) y la corrección de la documentación sobre la **neuroanatomía** (aprobada
desde la Fase 3).

El esqueleto es **contenido real pendiente de revisión académica**, y así se muestra. Los
nombres en español, la forma, las regiones y las descripciones son una propuesta preparada con
ayuda de IA; nada de eso se presenta como validado.

## 1. Objetivo

Cumplir la prioridad fijada el 13-12-2026: anatomía humana 3D real, empezando por el sistema
esquelético, con huesos seleccionables, fichas, relaciones, procedencia y pruebas. Y aplicar las
demás decisiones de ese día: Resend, rol de revisor académico, neuroanatomía, BodyParts3D,
navegadores, verificación del correo y PR #2.

## 2. Descripción técnica

- **Modelo 3D** (`tools/asset-pipeline`, `generate:skeleton`): lee la Release 4.0 verificando la
  SHA-256 de cada archivo, selecciona por el árbol IS-A de FMA las mallas de hueso, cartílago
  costal y disco intervertebral, las convierte a los ejes y unidades del proyecto (giro de −90°
  en X y milímetros a metros, sin reflexión) y escribe un GLB por nivel de detalle: HIGH
  completo (581 818 triángulos), MEDIUM y LOW simplificados con meshoptimizer, todos con Draco.
  Cada malla es un nodo con el identificador de su archivo (FJxxxx). La salida es determinista.
- **Importación** (`import_bodyparts3d_skeleton`): crea y publica las 147 estructuras por el
  flujo de cuatro ojos, con el nombre inglés y el FMA de la fuente y la curación del proyecto
  (`skeleton_structures.json`); aprueba la procedencia con un administrador del sistema, registra
  el activo con sus tres archivos y verifica los 242 nodos con su lateralidad. Es idempotente.
- **Revisión académica** (app `review`): perfiles de revisor, historial inmutable por versión,
  estado en las tablas de lectura (`academic_status`), independencia respecto a quien preparó la
  versión, formulario e historial en la administración, y `academic_review` en la API y la web.
- **Visor:** el evento de selección del núcleo lleva la lateralidad del nodo pulsado y el panel
  muestra «Lado pulsado» en las estructuras pares.
- **Correo:** adaptador `apps.core.mail.ResendEmailBackend` (API HTTP con la biblioteca
  estándar, solo HTTPS, `Idempotency-Key`) y `ACCOUNTS_REQUIRE_VERIFIED_EMAIL`, que en producción
  impide guardar el progreso y reportar a las cuentas sin verificar.
- **CI:** importa el esqueleto tras los datos ficticios y ejecuta las E2E en tres navegadores;
  Firefox, con ventana sobre Xvfb para tener WebGL sin GPU.

## 3. Archivos creados

| Ámbito          | Archivos                                                                                                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pipeline 3D     | `tools/asset-pipeline/src/bodyparts3d/{obj,skeleton,source}.ts`, `src/generate-skeleton.ts`, `test/skeleton.test.ts`                                                                                                                                                                              |
| Modelo          | `apps/web/dev-assets/bodyparts3d/esqueleto/v1/esqueleto-{high,medium,low}.glb` y `ATRIBUCION.txt`                                                                                                                                                                                                 |
| Datos           | `apps/backend/apps/anatomy/data/bodyparts3d/{skeleton_model.json,skeleton_structures.json,README.md}`                                                                                                                                                                                             |
| Backend         | `apps/anatomy/management/commands/import_bodyparts3d_skeleton.py`; app `apps/review/` (modelos, estado, servicios, formulario, administración, plantilla); `apps/core/mail.py`; migraciones `accounts.0004`, `core.0002`, `anatomy.0005-0006`, `learning.0002-0003`, `assets.0006`, `review.0001` |
| Pruebas backend | `tests/review/test_review.py`, `tests/anatomy/test_skeleton_import.py`, `tests/core/test_mail.py`, `tests/accounts/test_verified_email_requirement.py`                                                                                                                                            |
| Web             | `features/atlas/components/AcademicReviewNotice.tsx` y su prueba                                                                                                                                                                                                                                  |
| E2E             | `tests/e2e/specs/skeleton.spec.ts`, `tests/e2e/support/skeleton.ts`                                                                                                                                                                                                                               |
| Documentación   | ADR 0032 a 0035, `docs/performance/SKELETON_MEASUREMENTS.md` y sus JSON, este informe                                                                                                                                                                                                             |

## 4. Archivos modificados

Roles (`ACADEMIC_REVIEWER`), estados editoriales (`AcademicStatus` y estado publicado),
proyecciones de estructuras, relaciones y actividades, API (ficha, relaciones, actividades y
`/users/me/`), administración editorial (vista del revisor, enlaces y filtro), procedencia (la
licencia con su versión), núcleo del visor (lado pulsado), panel de selección, avisos de la web,
traducciones del backend, esquema OpenAPI y cliente tipado (contrato 1.5.0), configuración de
Playwright y de la CI, y la documentación de la sección 13.

## 5. Dependencias

- `meshoptimizer` 1.1 (MIT), solo en las herramientas de activos (no se distribuye).
- Ninguna dependencia nueva en el backend ni en la web: el adaptador de Resend usa la biblioteca
  estándar de Python.

## 6. Comandos exactos

```bash
# Generar el modelo (solo si cambia: necesita la Release 4.0 descargada y Node 24)
BP3D_SOURCE_DIR=<carpeta con isa_BP3D_4.0_obj_99.zip y las listas> pnpm --filter @anatomy-lab/asset-tools generate:skeleton

# Importar el esqueleto (en desarrollo, con las cuentas de seed_fictitious_content)
docker compose exec backend python manage.py import_bodyparts3d_skeleton --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com

# Pruebas
docker compose exec backend pytest --cov
pnpm verify
pnpm e2e
```

## 7. Código

Las piezas centrales son `generate-skeleton.ts` (modelo), `import_bodyparts3d_skeleton.py`
(publicación), `apps/review/services.py` (`record_review` y `review_blockers`),
`apps/core/editorial.py` (`PublishedReviewState`), `apps/core/mail.py` y
`HasVerifiedEmailWhenRequired`. Ninguna introduce un camino de publicación nuevo: todo pasa por
los servicios editoriales y de activos existentes.

## 8. Funcionamiento

1. El pipeline genera los GLB y `skeleton_model.json` desde la fuente verificada.
2. La importación publica las estructuras, aprueba la procedencia y el activo y verifica el
   mapeo. El contenido queda «pendiente de revisión académica».
3. El visor carga primero el nivel LOW y luego el de la calidad elegida; cada nodo seleccionable
   lleva a su estructura publicada.
4. La persona revisora (cuando se identifique) aprueba o devuelve cada versión desde la
   administración; la web muestra el estado.

## 9. Pruebas

| Suite                   | Resultado                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| Backend                 | 272 pruebas, 97,93 % de cobertura; `check --deploy`, migraciones y esquema OpenAPI sin cambios |
| Web                     | 229 pruebas; 97,19 % de sentencias y 88,05 % de ramas                                          |
| Núcleo del visor        | 104 pruebas; 99,72 % de sentencias y 93,89 % de ramas                                          |
| Herramientas de activos | 18 pruebas (la regeneración idéntica del esqueleto, con las fuentes y Node 24: pasa)           |
| Cliente de la API       | 3 pruebas                                                                                      |
| E2E local (Chromium)    | 41 de 41, dos ejecuciones seguidas (11 funcionales, 29 de accesibilidad y la del esqueleto)    |
| E2E en la CI            | Chromium y WebKit: 41 de 41. Firefox: ver «Hallazgos» (resultado de la última ejecución abajo) |
| `pnpm verify`           | Correcto (formato, lint, tipos, pruebas y build)                                               |

## 10. Resultado esperado

En `/viewer`, «Esqueleto humano (BodyParts3D 4.0)» con licencia CC BY 4.0. Al abrirlo, el
esqueleto completo; un clic selecciona un hueso, lo resalta y abre su panel (con el lado pulsado
si es par); «Aislar», «Ocultar» y «Abrir la ficha completa» funcionan; la ficha muestra el aviso
«Pendiente de revisión académica».

## 11. Posibles errores

| Síntoma                                                          | Causa                                                     | Solución                                                                              |
| ---------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| La importación dice que PRV-0002 debe aprobarla un administrador | La procedencia sigue en evaluación                        | Añadir `--approver` con un administrador del sistema o aprobarla en la administración |
| «suma SHA-256 distinta» al importar                              | La ficha de procedencia no corresponde a la Release usada | Revisar PRV-0002 antes de importar                                                    |
| El visor no muestra el esqueleto                                 | No se ejecutó la importación                              | Ejecutar `import_bodyparts3d_skeleton`                                                |
| Producción no arranca: `RESEND_API_KEY` o `DEFAULT_FROM_EMAIL`   | Falta la clave o el remitente no es de un dominio propio  | Seguir «Correo con Resend» en DEPLOYMENT.md                                           |

## 12. Cómo verificar que funciona

1. `docker compose up -d --wait`, `seed_fictitious_content` e `import_bodyparts3d_skeleton`
   (comandos de la sección 6).
2. Abrir <http://localhost:5173/viewer> y el esqueleto; seleccionar, aislar y ocultar huesos.
3. Abrir la ficha de un hueso desde el panel y comprobar el aviso de revisión académica, las
   regiones, el FMA y la bibliografía.
4. En la administración, con una cuenta con el rol de revisor académico y su perfil, abrir un
   hueso y registrar una revisión: la ficha pasa a «Aprobado…» o «Devuelto…».
5. `pnpm e2e` y `docker compose exec backend pytest`.

## 13. Documentación actualizada

ADR 0025, 0026 y 0028 (actualizaciones) y 0032 a 0035 (nuevos); ROADMAP, PROJECT_MASTER,
README, ARCHITECTURE, DATABASE, API_SPECIFICATION (1.5.0), SECURITY, DEPLOYMENT, TESTING,
LICENSING, DESIGN_SYSTEM, CHANGELOG, LOCAL_DEVELOPMENT, el registro de procedencia, el registro
de revisión académica, la guía editorial, el informe de la Fase 5 (nota de corrección) y las
mediciones del esqueleto.

## Hallazgos

- **OpenStax ya no es CC BY 4.0.** La fuente prevista para citar las articulaciones, OpenStax
  Anatomy and Physiology 2e, tiene hoy licencia CC BY-NC-SA 4.0 y prohíbe expresamente ingerir
  el libro en modelos de lenguaje o en productos de IA generativa sin permiso escrito (avisos de
  licencia de openstax.org, comprobados el 14-12-2026). Respetando esa condición, no se leyó su
  contenido anatómico, se borraron las copias descargadas y la ficha PRV-0004 queda como «no
  usar». Por eso **no hay articulaciones**: publicar relaciones citando una fuente sin haberla
  verificado sería presentar como verificable algo que no lo es.
- **Datos «parte de» de BodyParts3D 4.0 incoherentes:** el temporal figura en el viscerocráneo
  y la falange proximal del anular izquierdo, en el meñique. Solo se usaron para contrastar las
  regiones, no para la jerarquía.
- **Disco sin concepto propio:** la fuente asigna la malla FJ3211 al concepto genérico
  «intervertebral disk»; por su altura es el disco T12-L1 (comprobado dos veces con los límites
  de las mallas) y así se publica, marcado como deducido.
- **Firefox sin interfaz no tiene WebGL** en el ejecutor de GitHub («Exhausted GL driver
  options»): fallaban las 8 E2E que abren el visor. Se ejecuta con ventana sobre Xvfb. En la
  misma ejecución, la auditoría de axe de `/learning` cerró la página de Firefox («Page
  crashed»); la CI guarda ahora el registro del navegador para diagnosticarlo.
- **Las E2E suponían que solo había datos ficticios** (bibliografía, glosario y paginación): se
  generalizaron sin perder comprobaciones.
- **Calidad alta:** el recuento de triángulos y llamadas se duplica por la pasada de sombras, no
  por dibujar el modelo dos veces.
- **Traducciones que faltaban** en los filtros del glosario y de la bibliografía (Fase 5).

## Cambios de plan y decisiones

- La revisión académica es paralela a la publicación (no bloquea, por la decisión del
  13-12-2026); sustituye la consecuencia del ADR 0025 de no publicar contenido real sin revisor.
- La identidad del revisor no se publica en la API.
- Sin nombres latinos, por la licencia pendiente de la terminología.
- Nombres en español: el preferido según Terminologia Anatomica (fíbula, ulna, patela, talus,
  escápula) y los tradicionales como sinónimos (peroné, cúbito, rótula, astrágalo, omóplato).
- La importación usa el flujo de cuatro ojos con dos personas; en desarrollo y en la CI, las
  cuentas de desarrollo.
- Producción usa Resend por defecto; el proveedor sigue desacoplado.
- Músculos y neuroanatomía **no se iniciaron** en este avance: el esqueleto tenía prioridad y las
  relaciones que piden (origen, inserción, inervación, irrigación) necesitan la misma fuente
  verificable que las articulaciones.

## Propuestas pendientes de confirmación por el revisor académico

RA-10 y RA-11 (mapeo y contenido real del esqueleto), RA-17 (curación: nombres, forma,
regiones y sistemas), RA-18 (descripciones), RA-19 (disco T12-L1) y RA-20 (aspectos de la
revisión), además de las anteriores ([registro](../anatomy/ACADEMIC_REVIEW.md)).

## Decisiones pendientes del responsable del proyecto

1. **Fuente verificable de las relaciones anatómicas** (articulaciones y, después, músculos).
   Recomendación: **FMA** (Foundational Model of Anatomy), que ya identifica todas las
   estructuras de BodyParts3D y define relaciones como «articulates with», origen, inserción e
   inervación; antes hay que verificar su licencia y permitir su descarga desde el entorno.
   Alternativa: una curación manual del revisor académico con un texto de referencia.
2. **Persona revisora académica:** identificarla y registrar su perfil.
3. **Resend:** crear la cuenta, verificar el dominio y guardar `RESEND_API_KEY` antes de abrir el
   registro (el código no crea cuentas ni claves).
4. **Equipos de referencia** para medir los FPS (ADR 0027).
5. **Red del entorno:** se permitió `openstax.org` para verificar OpenStax; ya no hace falta y se
   puede retirar. La descarga de los artefactos de la CI (almacenamiento de GitHub en Azure) está
   bloqueada; los registros bastan, pero los informes HTML de Playwright no se pueden abrir desde
   aquí.

## Limitaciones de la verificación

- Los FPS medidos (WebGL por software) no valen para los objetivos de rendimiento.
- Firefox y WebKit solo se ejecutan en la CI (el entorno en la nube no puede descargarlos).
- La regeneración idéntica del modelo solo se comprueba con las fuentes descargadas, que no
  están en el repositorio (142 MB).
- La PR #2 sigue abierta hacia `main` solo para la CI: no se fusiona (no está autorizado).

## Siguiente paso

Con la decisión sobre la fuente de las relaciones: articulaciones del esqueleto y, después, el
sistema muscular con sus relaciones y la neuroanatomía, siguiendo el mismo método (fuente y
licencia verificadas, curación revisable y publicación por el flujo editorial).
