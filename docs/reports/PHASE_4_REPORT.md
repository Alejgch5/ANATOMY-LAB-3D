# Informe de la Fase 4: Integración

> Fecha: 9 de diciembre de 2026. Entregable del documento maestro: **atlas 3D conectado a la
> base de datos** y **primera demostración funcional** (sección 25). Estructura según la
> metodología obligatoria (sección 23). Las cifras proceden de la última ejecución completa en
> el entorno de desarrollo (Linux).

## Resumen

| Elemento (sección 22) | Resultado                                                                                                                                    | Verificación                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| API                   | Contrato 1.3.0 (compatible): recuento de regiones con sus subregiones y activos 3D por región con subregiones                                | Pruebas de backend, OpenAPI sin deriva      |
| Selección anatómica   | Clic en el modelo, lista, árbol anatómico, buscador y enlace profundo `?estructura=`; las estructuras de la ficha se seleccionan en 3D       | Pruebas de componentes y E2E con WebGL real |
| Fichas                | Ficha por tipo (sección 7.4) a partir de las relaciones tipadas: completa en el atlas y compacta en el panel derecho del visor               | Pruebas del módulo puro, de páginas y E2E   |
| Relaciones            | Secciones del tipo (origen, inervación, territorios...), resto por categoría, resaltado general o por sección y recorrido de nervios y vasos | Pruebas de componentes y E2E                |
| Buscador              | Combobox global en la cabecera con sugerencias, teclado y página de resultados paginada                                                      | Pruebas de componentes y E2E                |
| Navegación            | Atlas por sistemas y regiones, migas de pan, enlaces entre fichas, del atlas al visor y del visor a las fichas; región actual en el visor    | Pruebas de páginas y E2E                    |

**Primera demostración funcional (sección 25).** Los 13 pasos funcionan de principio a fin y los
recorre una prueba E2E (`tests/e2e/specs/first-demo.spec.ts`) con WebGL real:

| Paso                                  | Cómo se hace en la aplicación                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1. Abrir ANATOMY LAB 3D               | Portada → «Atlas» en la navegación principal                                                        |
| 2. Visualizar una región anatómica    | Atlas → Miembro superior → Brazo → «Abrir en el visor 3D»; el visor muestra «Región: Brazo»         |
| 3. Rotar                              | Arrastrar en el lienzo (o flechas del teclado); arrastrar no selecciona                             |
| 4. Acercar y alejar                   | Rueda, pellizco, teclas + y − o la barra rápida inferior                                            |
| 5. Seleccionar un músculo             | Clic en el modelo tras retirar la piel y la fascia con la disección (o desde la lista o el árbol)   |
| 6. Resaltar                           | Resaltado de la selección, etiqueta en el modelo, fila marcada en la lista y anuncio `aria-live`    |
| 7. Consultar su ficha                 | Panel derecho: origen con su accidente, inserción, acción, inervación, irrigación, compartimento... |
| 8. Ocultarlo                          | «Ocultar»: el mismo clic llega a la estructura que tenía detrás (el hueso)                          |
| 9. Seleccionar un nervio              | Árbol anatómico → Brazo → «Nervio de ejemplo» (o desde la inervación del músculo)                   |
| 10. Consultar su trayecto             | Sección «Trayecto» y «Ver el recorrido en el modelo» (el nervio con el resto translúcido)           |
| 11. Consultar los músculos que inerva | Sección «Territorio motor» (músculos A y B) y «Resaltar» solo ese territorio                        |
| 12. Mostrar estructuras relacionadas  | «Resaltar las relaciones en el modelo» (4 de 5 están en el modelo; el plexo no)                     |
| 13. Activar y desactivar capas        | Pestaña «Capas»: desactivar y volver a activar los nervios                                          |

Los datos son la red **FICTICIA** de desarrollo y todas las pantallas lo indican: no se
presentan como anatomía validada, que es la otra condición de la sección 25.

## 1. Objetivo

Conectar el visor 3D de la Fase 3 con la base de conocimiento de la Fase 2 en un atlas
navegable: explorar por sistemas y regiones, buscar, leer la ficha completa de cada estructura
con los atributos de su tipo, ver sus relaciones y pasar del atlas al modelo 3D y de vuelta,
hasta completar la primera demostración funcional.

## 2. Descripción técnica

- **Ficha por tipo** (ADR 0022): `apps/web/src/features/atlas/card/sections.ts` convierte la
  ficha publicada y sus relaciones en las secciones de la sección 7.4. Cada relación aparece una
  vez; las que no son de ninguna sección forman «Relaciones», agrupadas por categoría. La misma
  función alimenta la ficha completa y la compacta del visor.
- **Atlas** (ADR 0023): `/atlas` (buscador, sistemas, árbol de regiones y modelos),
  `/atlas/systems/:code`, `/atlas/regions/:code`, `/atlas/structures/:id` y
  `/atlas/search?q=`. Datos con TanStack Query (`features/atlas/api.ts`), compartidos con el
  visor. Las páginas no importan Three.js.
- **Buscador global:** combobox WAI-ARIA 1.2 en la cabecera (250 ms de espera, 2 caracteres y 8
  sugerencias) sobre el filtro `search`, que ahora tolera erratas en palabras de 4 letras o más
  y ordena por relevancia (similitud de trigramas), como preveía la Fase 2.
- **Visor** (ADR 0024): ficha compacta en el panel derecho (en columna desde 1280 px), selección
  en 3D desde la ficha, «Resaltar» por sección, «Ver el recorrido» (aislamiento translúcido),
  enlace profundo `?estructura=`, región actual, árbol anatómico y barra rápida inferior. El
  núcleo añade `zoom(1 | -1)`.
- **Backend:** `total_structure_count` en `GET /regions/` (consulta recursiva, sin repetir) y
  `?region=` de los activos con subregiones. El comando `seed_fictitious_content` crea ahora una
  red que cubre la demostración: dos músculos, un plexo que no está en el modelo, trayectos,
  raíces, articulación con superficies, accidentes, nombres latinos, sinónimos, función y
  aplicación clínica (12 estructuras y 20 relaciones).
- **Modelo ficticio:** un segundo músculo, posterior y más fino, con sus dos instancias (20 nodos
  mapeados). Los GLB se regeneran de forma determinista.

## 3. Archivos creados

| Ámbito        | Archivos                                                                                                                                                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Atlas (web)   | `apps/web/src/features/atlas/`: `api.ts`, `paths.ts`, `regions.ts`, `text.ts`, `GlobalSearch.tsx`, `AtlasHomePage.tsx`, `SystemPage.tsx`, `RegionPage.tsx`, `StructurePage.tsx`, `SearchPage.tsx` y sus pruebas                                          |
| Ficha         | `apps/web/src/features/atlas/card/`: `sections.ts` (y su prueba), `format.ts`, `citations.ts`, `renderers.tsx`, `CardSections.tsx`, `StructureCardView.tsx`, `Bibliography.tsx`, `ReportForm.tsx`                                                        |
| Componentes   | `apps/web/src/features/atlas/components/`: `Breadcrumbs.tsx`, `StructureList.tsx`, `FictitiousBadge.tsx`; `apps/web/src/hooks/useDebouncedValue.ts`                                                                                                      |
| Visor (web)   | `apps/web/src/features/viewer/`: `QuickToolbar.tsx`, `structureTree.ts` (y su prueba), `panels/CompactCard.tsx`, `Comparison.tsx`, `StructureRow.tsx`, `StructureTree.tsx`, `lateralities.ts`                                                            |
| Textos        | `apps/web/src/i18n/messages/atlas.es.ts`, `atlas.en.ts`                                                                                                                                                                                                  |
| Pruebas       | `apps/web/src/test/anatomy.ts` (datos ficticios del atlas), `tests/e2e/specs/first-demo.spec.ts`, `tests/e2e/support/viewer.ts`                                                                                                                          |
| Documentación | ADR [0022](../decisions/0022-ficha-por-tipo-a-partir-de-relaciones-tipadas.md), [0023](../decisions/0023-atlas-rutas-buscador-y-enlace-con-el-visor.md), [0024](../decisions/0024-distribucion-del-visor-ficha-barra-inferior-y-arbol.md) y este informe |

## 4. Archivos modificados

| Ámbito    | Archivos                                                                                                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Backend   | `apps/anatomy/api/{serializers,views}.py` (recuento con subregiones), `apps/assets/api.py` (filtro por región), `management/commands/seed_fictitious_content.py` y `fictitious_model.json`, `config/settings/base.py` (0.4.0 y contrato 1.3.0) y sus pruebas |
| Contrato  | `packages/api-client/openapi/schema.yaml`, `src/generated/schema.ts`, `src/index.ts` (tipos de la ficha)                                                                                                                                                     |
| Núcleo    | `packages/viewer-core/src/AnatomyViewer.ts`, `managers/CameraManager.ts` (`zoom`) y sus pruebas                                                                                                                                                              |
| Web       | `app/routes.tsx`, `layouts/MainLayout.tsx` (buscador y «Atlas»), `components/icons.tsx`, visor (`ViewerPage`, `ViewerStatusBar`, `api.ts`, `text.ts`, `panels/{SelectionPanel,StructuresPanel,LayersPanel}.tsx`), portada, panel, textos y pruebas del visor |
| Modelo    | `tools/asset-pipeline/src/fictitiousModel.ts` y su prueba; `apps/web/dev-assets/ficticio/brazo/v1/modelo-{high,low}.glb` regenerados                                                                                                                         |
| E2E       | `tests/e2e/specs/viewer.spec.ts` (utilidades compartidas, músculo A y nuevo encuadre), `landing-and-status.spec.ts` (0.4.0), `tsconfig.json`                                                                                                                 |
| Versiones | `package.json` de la raíz y de los paquetes (0.4.0)                                                                                                                                                                                                          |

## 5. Dependencias

**Ninguna nueva.** La Fase 4 usa las dependencias de las Fases 1-3 (React Router, TanStack
Query, Three.js...). `pnpm licenses list --prod` da las mismas licencias que al cierre de la
Fase 3 ([LICENSING](../LICENSING.md#dependencias-de-software)).

## 6. Comandos exactos

```bash
docker compose up --build -d --wait
docker compose exec backend python manage.py seed_fictitious_content --reset
```

```bash
pnpm install
pnpm verify
pnpm --filter @anatomy-lab/web test:coverage
pnpm --filter @anatomy-lab/viewer-core test:coverage
```

```bash
docker compose exec backend pytest --cov
```

```bash
pnpm e2e
```

Atlas: <http://localhost:5173/atlas>. Visor con una estructura seleccionada:
`/viewer/<id del activo>?estructura=<id de la estructura>`.

## 7. Código

| Pieza                          | Archivo                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Ficha por tipo                 | `apps/web/src/features/atlas/card/sections.ts` (`buildCardModel`)            |
| Presentación de la ficha       | `apps/web/src/features/atlas/card/CardSections.tsx`, `StructureCardView.tsx` |
| Ficha compacta del visor       | `apps/web/src/features/viewer/panels/CompactCard.tsx`                        |
| Datos del atlas                | `apps/web/src/features/atlas/api.ts`                                         |
| Buscador global                | `apps/web/src/features/atlas/GlobalSearch.tsx`                               |
| Páginas del atlas              | `apps/web/src/features/atlas/*Page.tsx`                                      |
| Enlace profundo y distribución | `apps/web/src/features/viewer/ViewerPage.tsx`                                |
| Árbol anatómico                | `apps/web/src/features/viewer/structureTree.ts`, `panels/StructureTree.tsx`  |
| Barra rápida                   | `apps/web/src/features/viewer/QuickToolbar.tsx`                              |
| Recuentos por región           | `apps/backend/apps/anatomy/api/views.py` (`published_region_totals`)         |
| Datos ficticios                | `apps/backend/apps/anatomy/management/commands/seed_fictitious_content.py`   |

## 8. Funcionamiento

1. El atlas lee los catálogos (`/systems/`, `/regions/`) y muestra solo con enlace las
   categorías con contenido publicado.
2. Una región lista sus subregiones, sus modelos 3D (incluidos los de las subregiones) y sus
   estructuras; un sistema, sus estructuras. Todo es paginado y filtrable por tipo.
3. La ficha pide la estructura y sus relaciones y `buildCardModel` las organiza por tipo. Desde
   la ficha, «Ver en el modelo 3D» abre el visor con `?estructura=`.
4. En el visor, al seleccionar una estructura (clic, lista, árbol, buscador o enlace), el panel
   derecho carga la misma ficha; sus estructuras relacionadas que están en el modelo se
   seleccionan con un clic y se pueden resaltar todas o por sección.
5. El buscador de la cabecera sugiere estructuras mientras se escribe y abre la ficha elegida o
   la página de resultados.

## 9. Pruebas

| Suite                 | Pruebas | Resultado                                                        |
| --------------------- | ------- | ---------------------------------------------------------------- |
| Backend               | 153     | Todas pasan; 97,66 % de cobertura                                |
| Núcleo del visor      | 96      | Todas pasan; 99,71 % sentencias, 93,83 % ramas                   |
| Web                   | 177     | Todas pasan; 97,42 % sentencias, 87,65 % ramas                   |
| Herramientas 3D       | 7       | Todas pasan (incluida la regeneración idéntica)                  |
| Cliente de la API     | 3       | Todas pasan                                                      |
| E2E (stack de Docker) | 9       | Todas pasan, entre ellas la primera demostración de los 13 pasos |

Otras comprobaciones ejecutadas: Ruff (lint y formato), `manage.py check`, migraciones al día,
esquema OpenAPI y tipos generados sin cambios pendientes, `pnpm verify` (formato, lint, tipos,
pruebas y build) y el comprobador de enlaces de la documentación.

Tamaños del build: paquete principal 469 kB (145 kB con gzip; 417 kB en la Fase 3, la
diferencia son las páginas del atlas) y fragmento del visor 1,19 MB (327 kB con gzip), que solo
se descarga al abrirlo.

**Verificación manual en Chromium con WebGL** (script de Playwright a 1440 × 900, 1280 × 720,
1100 × 800 y 390 × 844): inicio del atlas, región, ficha del nervio, sugerencias del buscador,
visor con `?estructura=`, recorrido del nervio y las tres distribuciones del visor. Sin errores
en la consola, salvo el 401 esperado al intentar renovar una sesión que no existe. Las capturas
sirvieron para corregir dos solapes (ver «Hallazgos»).

## 10. Resultado esperado

- <http://localhost:5173/atlas> muestra el buscador, 15 sistemas (con enlace los 6 con
  contenido ficticio), el árbol de regiones con «Miembro superior» y sus subregiones, y el
  enlace a los modelos 3D.
- La ficha del nervio de ejemplo muestra raíces, trayecto, plexos (el plexo de ejemplo),
  territorio motor (músculos A y B), territorio sensitivo (la piel), lesiones relacionadas,
  función, relaciones, terminología y bibliografía, con el aviso de contenido ficticio.
- «Ver en el modelo 3D» abre el visor con el nervio seleccionado y su ficha compacta;
  «Ver el recorrido en el modelo» lo muestra entero con el resto translúcido.
- Los 13 pasos de la sección 25 se pueden hacer a mano como describe el «Resumen».

## 11. Posibles errores

| Síntoma                                              | Causa                                                         | Solución                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| «El archivo descargado no coincide con su suma…»     | Datos ficticios de la Fase 3 con el modelo nuevo de la Fase 4 | `seed_fictitious_content --reset`                            |
| El atlas muestra todo «Sin contenido publicado»      | Faltan los datos ficticios                                    | `seed_fictitious_content`                                    |
| «La estructura del enlace no aparece en este modelo» | La estructura no tiene nodos verificados en ese activo        | Abrir otro modelo desde la ficha o revisar el mapeo de nodos |
| Las E2E del visor fallan con «1 de 9 estructuras»    | Base de datos con los datos ficticios antiguos                | `seed_fictitious_content --reset` antes de `pnpm e2e`        |
| «Inicia sesión para reportar un error»               | Reportar exige una cuenta (la API devuelve 401 sin sesión)    | Iniciar sesión; el enlace vuelve a la ficha (`?next=`)       |

## 12. Cómo verificar que funciona

1. `docker compose up --build -d --wait` y
   `docker compose exec backend python manage.py seed_fictitious_content --reset`.
2. Abre <http://localhost:5173> y sigue los 13 pasos del «Resumen».
3. Busca «nervio» en la cabecera, abre su ficha y pulsa «Ver en el modelo 3D».
4. Ejecuta las pruebas de la sección 6 (`pnpm e2e` incluye la demostración completa).

## 13. Documentación actualizada

- **Nueva:** ADR [0022-0024](../decisions/README.md) y este informe.
- **Actualizada:**
  - [API_SPECIFICATION](../API_SPECIFICATION.md) (contrato 1.3.0) y
    [ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md) (datos ficticios y de los datos a la ficha);
  - [ARCHITECTURE](../ARCHITECTURE.md) (módulo `atlas` y flujo de la ficha),
    [3D_ENGINE](../3D_ENGINE.md) (integración, barra rápida, modelo ficticio y limitaciones) y
    [DESIGN_SYSTEM](../DESIGN_SYSTEM.md) (componentes, pantallas y distribución del visor);
  - [TESTING](../TESTING.md), [LICENSING](../LICENSING.md) y el
    [registro de procedencia](../licensing/PROVENANCE_REGISTER.md);
  - [ROADMAP](../ROADMAP.md), [PROJECT_MASTER](../PROJECT_MASTER.md),
    [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md), [CHANGELOG](../CHANGELOG.md) y el
    README.

## Hallazgos corregidos durante la fase

| Hallazgo                                                                                                                                                                                       | Corrección                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| «Ver en el modelo 3D» tenía un nombre accesible distinto del texto visible (incumplía WCAG 2.5.3, lo detectó el script de verificación manual)                                                 | El nombre empieza por el texto visible y nombra el modelo con un sufijo solo para lectores          |
| A 1280 px la barra rápida pisaba la atribución de la licencia; entre 1024 y 1279 px la ficha superpuesta tapaba la barra                                                                       | Barra y licencia apiladas en un mismo contenedor; en lg la barra se alinea a la izquierda           |
| En móvil el selector de vistas de la barra quedaba bajo el gizmo de orientación                                                                                                                | En móvil se omite (las vistas siguen en «Herramientas»)                                             |
| Con la ficha en columna, el lienzo cambia de ancho al seleccionar y la E2E de la Fase 3 hacía clic en coordenadas ya no válidas                                                                | Utilidad `frameAnterior` en las E2E: se vuelve a encuadrar antes de calcular puntos del modelo      |
| En el buscador, la flecha arriba sin opción activa iba a la segunda opción en lugar de a la última (lo detectó una prueba)                                                                     | Sin opción activa, ↓ va a la primera y ↑ a la última                                                |
| El aviso de «estructura del enlace que no está en el modelo» se guardaba con `setState` dentro de un efecto (aviso del linter de React)                                                        | Se calcula a partir del estado del visor                                                            |
| [ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md) describía la red ficticia de la Fase 2 (7 estructuras)                                                                                          | Descripción actualizada                                                                             |
| **Error previo (Fase 3):** la guía de una relación entre estructuras pares iba de un centro común a otro, por el plano medio entre los dos miembros (lo reveló la captura final del recorrido) | Una guía por instancia, que une cada lado con el mismo lado (`guideSegments`); pruebas de regresión |

## Cambios de plan y decisiones

- **Segundo músculo ficticio en el modelo 3D:** para que el paso 11 («los músculos que inerva»)
  muestre más de uno, el generador añade un músculo posterior con sus dos instancias. El
  músculo existente pasa a llamarse «Músculo de ejemplo A». Hay que recrear los datos
  (`--reset`).
- **Jerarquía ficticia:** la arista «hueso A parte de la articulación» de la Fase 3 no tenía
  sentido como ejemplo; ahora los dos músculos forman parte del compartimento.
- **Cambios de API compatibles** (contrato 1.3.0): el recuento con subregiones evita presentar
  como vacía una región cuyo contenido está en sus subregiones, y el filtro de activos se alinea
  con el de estructuras.
- **Ficha en el cliente** (ADR 0022) en lugar de columnas calculadas en la publicación: no
  duplica la verdad de las relaciones ni exige migraciones si cambia la organización.
- **Árbol anatómico con botones desplegables** y no con `role="tree"` (ADR 0024).
- **Búsqueda con tolerancia a erratas y orden por relevancia:** [DATABASE](../DATABASE.md#búsqueda)
  los preveía para esta fase desde la Fase 2. Se apoyan en el índice de trigramas existente, sin
  dependencias nuevas, con parámetros iniciales (4 letras, umbral 0,6).

## Propuestas pendientes de confirmación por el revisor anatómico

1. Correspondencia entre tipos de relación y secciones de la ficha, y las secciones que la
   sección 7.4 no nombra: «Territorio drenado», perfiles de vaso, ligamento, tendón,
   compartimento, espacio y nódulo linfático, y datos de cabecera
   ([ADR 0022](../decisions/0022-ficha-por-tipo-a-partir-de-relaciones-tipadas.md)).
2. Que la aplicación clínica del nervio se presente como «Lesiones relacionadas».
3. Las propuestas de la Fase 3 siguen abiertas: orden de disección y capa de los tipos sin capa
   por defecto.

## Decisiones pendientes del responsable del proyecto

1. **Restablecimiento de la contraseña y verificación del correo en la Fase 5:** lo propuse en
   la Fase 2 y sigue sin respuesta; la hoja de ruta los mantiene reprogramados.
2. **Revisor anatómico y modelos con licencia:** siguen bloqueando la demostración con contenido
   real.
3. **Dispositivos de referencia** para el [protocolo de medición](../performance/MEASUREMENT_PROTOCOL.md).
4. **Pull request hacia `main`** para que se ejecute la CI en GitHub (no la abro sin tu
   indicación).

## Limitaciones de la verificación

1. **Contenido:** la demostración usa datos ficticios. Con contenido real habrá que repetirla
   cuando haya revisor, terminología con licencia y modelos aprobados.
2. **Rendimiento en dispositivos reales:** sin medir (WebGL por software en este entorno).
3. **Navegadores:** solo Chromium (escritorio y vista móvil). Faltan Safari y Firefox.
4. **Accesibilidad:** cubierta con pruebas de roles, nombres y teclado. Faltan la revisión con
   lectores de pantalla y la auditoría con axe.
5. **Búsqueda:** la relevancia y la tolerancia a erratas usan parámetros iniciales sin medir
   con contenido real, y un término de una sola letra coincide con muchos nombres (cada palabra
   debe aparecer como texto).
6. **Enlace profundo de ida:** la selección posterior no cambia la dirección.
7. **Entre 1024 y 1279 px** la ficha superpuesta puede tapar parte del modelo.
8. **Windows 11 y GitHub Actions:** las mismas limitaciones que en las fases anteriores. La CI
   no ha cambiado en esta fase (la nueva E2E se ejecuta con `pnpm e2e`), pero sigue sin
   ejecutarse en GitHub.

## Siguiente paso

**Fase 5 (Aprendizaje)**, tras tu autorización: biblioteca, lecciones, disección, recorridos y
progreso, más el restablecimiento de la contraseña y la verificación del correo si confirmas su
reprogramación. Para que el atlas y la demostración usen contenido real hace falta, en paralelo,
identificar al revisor anatómico y aprobar al menos una fuente de modelos 3D.

## Anexo: decisiones del responsable tras el cierre (9 de diciembre de 2026)

El responsable respondió a las decisiones pendientes:

- autenticación pendiente en la Fase 5;
- revisión académica ([ADR 0025](../decisions/0025-proceso-de-revision-academica.md));
- fuentes 3D y Blender ([ADR 0026](../decisions/0026-fuentes-de-activos-3d-y-preparacion-con-blender.md));
- perfiles y objetivos de rendimiento ([ADR 0027](../decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md));
- pull request hacia `main` sin fusión automática.

Las primeras ejecuciones de la CI en GitHub sacaron a la luz tres fallos, ya corregidos: el
modelo ficticio generado con Node 22, la pérdida de los volúmenes de `node_modules` del
contenedor web y una comparación de capturas del lienzo demasiado estricta en el trabajo E2E.
Las causas, las correcciones y las limitaciones están en
[TESTING](../TESTING.md#integración-continua).
