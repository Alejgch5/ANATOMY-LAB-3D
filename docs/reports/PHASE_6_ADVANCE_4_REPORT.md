# Informe de avance 4 de la Fase 6: la anatomía femenina (Human Reference Atlas)

> Fecha: 16 de diciembre de 2026. Decisión del responsable del proyecto del 16-12-2026: «agrega la
> anatomía femenina con el Human Reference Atlas». Estructura según la metodología obligatoria
> (sección 23). Las cifras proceden de la última ejecución completa en el entorno de desarrollo
> (Linux).

## Resumen

| Objetivo                                   | Resultado                                                                                                                                                                                           |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fuente verificada                          | **Hecho.** «3D Reference Organ Set for United, Female» v1.10 (10-12-2026), Kristen Browne y Heidi Schlehlein, HRA (HuBMAP, NIH), DOI 10.48539/HBM637.DWBM.744, **CC BY 4.0**, con sus sumas SHA-256 |
| Aparato reproductor femenino               | **Hecho.** Útero (cuerpo, fondo, cuello, istmo, paredes, ostios), ovarios, tubas uterinas (ampolla, istmo, infundíbulo, fimbria), vagina, ligamentos del útero y del ovario y bolsa vesicouterina   |
| Mama                                       | **Hecho.** Lóbulos, conductos y senos lactíferos, pezón, areola, tubérculos areolares, tejido adiposo y ligamentos suspensorios (modelo esculpido, indicado en la procedencia)                      |
| Un cuerpo femenino completo en el visor    | **Hecho.** «Cuerpo femenino (Human Reference Atlas)»: 832 nodos mapeados a 523 estructuras (315 nuevas y 208 de BodyParts3D y Z-Anatomy) y 95 mallas de contexto sin identidad                      |
| Relaciones                                 | **Hecho.** 1366 relaciones de FMA (antes 1263), entre ellas el origen y el territorio de la arteria uterina y la inervación de la vagina y el ovario                                                |
| Pruebas y mediciones                       | **Hecho.** Backend, herramientas de activos y E2E; mediciones en las tres calidades sin errores                                                                                                     |
| Lo que el HRA tiene y no es de este cuerpo | **No entra:** la placenta (esculpida y colocada fuera del cuerpo) y el nódulo linfático (datos de ratón)                                                                                            |

Todo el contenido nuevo se publica por el flujo de cuatro ojos con su **revisión académica
pendiente** (RA-25).

## 1. Objetivo

Añadir la anatomía femenina, que ninguno de los modelos anteriores tenía, con una fuente
verificada, sin sustituir lo desconocido por suposiciones.

## 2. Descripción técnica

- **Verificación de la fuente** (ficha JSON-LD de la versión y `graph.json`): versión, fecha,
  autoría, DOI, licencia y cita; componentes con otro origen en la ficha de cada órgano de
  referencia (cerebro del atlas de Allen, CC BY 4.0 desde su versión 1.3; mama y placenta
  esculpidas; nódulo linfático de ratón). Para la correspondencia, la copia de Uberon v20261105
  que publica el propio HRA (CC BY 4.0).
- **Ejes:** los del HRA ya son los del proyecto (+X izquierda, +Y superior, +Z anterior, en
  metros), comprobado con el corazón, el bazo, el hígado y los riñones del modelo.
- **Inventario** (`apps/anatomy/hra`, `curate_hra`): la estructura de cada malla por el crosswalk
  del HRA (FMA, o Uberon y su referencia cruzada a FMA), la etiqueta, el nombre del nodo, el
  homólogo o el grupo, con **seis correcciones** explícitas de errores del crosswalk; el lado, por
  la posición (el cerebro de Allen está reflejado y los ligamentos redondos tienen los nombres
  cruzados); las mitades de las estructuras impares, una sola estructura; lo que nada identifica,
  contexto.
- **Curación:** las reglas del cuerpo (ADR 0037) con dos grupos nuevos (aparato reproductor
  femenino y mama), tipos para núcleos y tractos del encéfalo, regiones por el componente del HRA
  y nombres de la TA2 de Z-Anatomy o propuestos.
- **Modelo** (`generate:hra`): coordenadas del mundo, normales por vértice tras soldar y
  simplificar, presupuesto de triángulos por superficie y Draco: 4,05 M, 1,33 M y 0,28 M
  triángulos (11,2 MB, 5,1 MB y 1,9 MB).
- **Importación** (`import_hra`): estructuras nuevas (las identificadas solo por Uberon, con
  identificador «otro»), activo CC BY 4.0 con su atribución, mapeo verificado con el lado y la
  procedencia en una ficha nueva (migración `assets` 0010). `extract_fma_relations` incluye las
  estructuras nuevas.

## 3. Archivos creados

- Backend: `apps/anatomy/hra/{__init__,source,glb,uberon,inventory,curation}.py`, comandos
  `curate_hra` e `import_hra`, migración `assets` 0010 y `tests/anatomy/test_hra.py`.
- Datos: `apps/anatomy/data/hra/{hra_nodes,hra_structures,hra_names_es,hra_model}.json` y su
  README.
- Activos: `tools/asset-pipeline/src/generate-hra.ts`, `src/hra/bake.ts`, `test/hra.test.ts` y
  `apps/web/dev-assets/hra/cuerpo-femenino/v1/` (tres GLB y `ATRIBUCION.txt`).
- E2E: `tests/e2e/specs/hra.spec.ts`.
- Documentación: ADR 0039, `docs/performance/HRA_MEASUREMENTS.md` (con los JSON de `data/`) y
  este informe.

## 4. Archivos modificados

- Backend: grupos `GENITAL_FEMALE` y `BREAST` (`bodyparts3d/body.py`), frase del sistema
  reproductor femenino y región de la rodilla (`bodyparts3d/curation.py`), fuentes del HRA y de
  Uberon (`services/sources.py`), `extract_fma_relations` (también la curación del HRA),
  `fma_relations.json` y los nombres de tres nervios nuevos (`fma_structures_es.json`).
- Pruebas: el recuento de las relaciones de FMA y el registro de procedencia con el HRA.
- Activos: rutas, materiales de los grupos nuevos y el script `generate:hra`.
- CI: el paso «Cuerpo femenino del Human Reference Atlas» antes de las relaciones de FMA.
- Documentación: LICENSING, PROVENANCE_REGISTER, PROJECT_MASTER, ROADMAP, CHANGELOG, TESTING,
  ACADEMIC_REVIEW, EDITORIAL_GUIDE, LOCAL_DEVELOPMENT, 3D_ENGINE, README e índice de ADR.

## 5. Dependencias

Ninguna nueva. En la red del entorno se añadieron, con la aprobación del responsable,
`cdn.humanatlas.io`, `lod.humanatlas.io` y `humanatlas.io` para descargar y verificar la fuente.

## 6. Comandos exactos

```bash
python manage.py curate_hra --hra <carpeta v1.10> --uberon <graph.nt> --fma <fma.owl> --z-anatomy <repositorio de Z-Anatomy>
pnpm --filter @anatomy-lab/asset-tools generate:hra --source <carpeta v1.10>
python manage.py extract_fma_relations --source <fma.owl>
python manage.py import_hra --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
python manage.py import_fma_relations --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

## 7. Código

Las reglas están en `apps/anatomy/hra/inventory.py` (identificación, lado, mitades, grupo y las
tablas explícitas `CORRECTIONS`, `CONTEXT_OVERRIDES`, `EQUIVALENCES`, `NAME_ALIASES` y
`NAME_REJECTED`, cada entrada con su motivo) y en `curation.py`; la geometría, en
`tools/asset-pipeline/src/generate-hra.ts` y `src/hra/bake.ts`.

## 8. Funcionamiento

En `/viewer`, la tarjeta «Cuerpo femenino (Human Reference Atlas)» muestra la licencia CC BY 4.0 y
la atribución. En el visor, al quitar la capa «Piel» se ven los órganos; la búsqueda de «útero»
lista sus partes; la arteria uterina muestra su origen (división anterior de la arteria ilíaca
interna) y lo que irriga (vagina y uréter); el ovario es par y su ficha cita el HRA y FMA. Las
mallas de contexto forman la capa «Sin capa (contexto)».

## 9. Pruebas

- Backend: 349 pruebas (33 del HRA) y cobertura del 97,0 %; Ruff, `makemigrations --check` y
  `check` limpios; el esquema OpenAPI no cambia.
- `pnpm verify`: web 230, viewer-core 104, herramientas de activos 30 (y 1 omitida), api-client 3.
- E2E en local (Chromium): 44 de 44, con `specs/hra.spec.ts`.
- CI (commit `50a121c`): Backend, Frontend y las E2E en Chromium, Firefox y WebKit pasan, 44 de
  44 en cada navegador, con el cuerpo femenino del HRA importado.

## 10. Resultado esperado

Un cuerpo femenino real y seleccionable, con el aparato reproductor y la mama en su sitio, sus
fichas, sus relaciones de FMA y su procedencia, en el mismo visor que los otros tres modelos.

## 11. Posibles errores

- Si el HRA publica otra versión, las sumas SHA-256 detienen la curación y la generación: hay
  que verificarla y registrarla como una versión nueva del activo.
- Si el crosswalk cambia, una corrección caducada detiene la curación para revisarla.
- `import_hra` exige haber importado antes BodyParts3D y Z-Anatomy (reutiliza 208 estructuras).

## 12. Cómo verificar que funciona

1. Importar en el orden de la CI (README) y abrir `/viewer`.
2. Abrir «Cuerpo femenino (Human Reference Atlas)» con calidad baja: «523 de 523 estructuras».
3. `pnpm --filter @anatomy-lab/e2e exec playwright test specs/hra.spec.ts`.

## 13. Documentación actualizada

ADR 0039, README de los datos del HRA, registro de procedencia (verificación e incorporación),
LICENSING, mediciones, TESTING, ACADEMIC_REVIEW (RA-25), EDITORIAL_GUIDE, LOCAL_DEVELOPMENT,
ROADMAP, CHANGELOG, PROJECT_MASTER, 3D_ENGINE y README.

## Hallazgos

- **Errores del crosswalk del HRA** (corregidos y documentados): la vena rectal superior y la
  mesentérica inferior dadas como arterias, las venas pulmonares inferiores con los lados
  cambiados, la descendente anterior dada como rama de la arteria pulmonar izquierda y la parte
  superior del duodeno dada como el duodeno entero.
- **El cerebro de Allen está reflejado** en el conjunto: todos sus nodos «_L» quedan a la derecha
  del sujeto; los ligamentos redondos del útero tienen los nombres cruzados. El lado se toma de la
  posición.
- **Una malla dice «ostio abdominal de la tuba uterina» y está dentro del útero:** queda como
  contexto.
- **180 regiones del cerebro de Allen no están en el crosswalk:** 98 se identifican por su nombre
  o su homólogo; 82 quedan como contexto.

## Cambios de plan y decisiones

- El conjunto entero como un cuerpo propio, y no los órganos femeninos sueltos (ADR 0039).
- Fuera la placenta (fuera del cuerpo) y el nódulo linfático (datos de ratón).
- Lo que nada identifica no recibe una identidad supuesta: queda como contexto.
- Si la clase con lado ya es una estructura del proyecto, se reutiliza tal cual.

## Propuestas pendientes de confirmación por el revisor académico

RA-25 (curación del HRA: correcciones, lados, grupos, tipos, 179 nombres propuestos y contexto) y
RA-23 (las 1366 relaciones de FMA).

## Decisiones pendientes del responsable del proyecto

- Aprobar la ficha de procedencia del HRA (la aprueba un administrador del sistema).
- Si se quiere la placenta (anatomía del embarazo), como modelo aparte.
- Fuente de las acciones musculares (sigue pendiente).

## Limitaciones de la verificación

- Mediciones con WebGL por software (SwiftShader): valen los pesos, la memoria y los tiempos, no
  los FPS.
- Las 82 regiones profundas del cerebro sin identificar necesitan la ontología del atlas de Allen.

## Siguiente paso

Con la anatomía de las fuentes verificadas completa, la Fase 6 sigue con las evaluaciones.
