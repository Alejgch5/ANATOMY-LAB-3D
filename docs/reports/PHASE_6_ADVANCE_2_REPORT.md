# Informe de avance 2 de la Fase 6: FMA como fuente de las relaciones y anatomía completa

> Fecha: 15 de diciembre de 2026. Decisión del responsable del proyecto del 15-12-2026: «Usa FMA
> como fuente de las relaciones; necesito que terminemos toda la anatomía en esta fase; después
> seguiremos con las funcionalidades». Estructura según la metodología obligatoria (sección 23).
> Las cifras proceden de la última ejecución completa en el entorno de desarrollo (Linux) y de la
> CI de la PR #2.

## Resumen

| Objetivo                                   | Resultado                                                                                                                                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FMA como fuente verificable                | **Hecho.** FMA 5.1.0 descargada del servidor oficial de la Universidad de Washington; licencia **CC BY 4.0** verificada en el archivo `LICENSE` de la versión; ficha PRV-0005; extractor reproducible que solo lee el archivo verificado por su SHA-256 |
| Articulaciones del esqueleto               | **Hecho.** 173 articulaciones (172 entre huesos y cartílagos del esqueleto y una de la laringe), publicadas y visibles en la ficha («Articulaciones»)                                                                                                   |
| Anatomía completa de BodyParts3D 4.0       | **Hecho.** Cuerpo humano con las 2229 mallas en un activo con capas y 897 estructuras nuevas (músculos, arterias, venas, corazón, sistema nervioso central, nervios de la órbita, vísceras, órganos de los sentidos y piel)                             |
| Músculos: origen, inserción, inervación    | **Hecho con lo que declara FMA:** 39 orígenes, 24 inserciones, 10 uniones sin precisar, 227 inervaciones (con 77 nervios periféricos sin modelo 3D) y 119 irrigaciones. **Acción: no**, FMA no describe funciones                                       |
| Vasos y nervios: ramas, drenaje, trayectos | **Hecho:** 200 ramas, 109 drenajes venosos y 8 continuidades                                                                                                                                                                                            |
| Pruebas y mediciones                       | **Hecho:** pruebas de todas las capas (backend 299, web 230, núcleo del visor 104, activos 20) y E2E del cuerpo completo; mediciones del cuerpo con WebGL por software ([BODY_MEASUREMENTS](../performance/BODY_MEASUREMENTS.md))                       |

Todo el contenido nuevo se publica por el flujo de cuatro ojos con su **revisión académica
pendiente** (ADR 0032): los nombres en español y las descripciones son una propuesta preparada con
ayuda de IA; las relaciones salen de FMA con las aserciones y el camino recorrido en cada cita.

## 1. Objetivo

Usar FMA como fuente de todas las relaciones anatómicas y completar en esta fase toda la anatomía
disponible con licencia verificada (BodyParts3D 4.0), sin sustituir lo desconocido por
suposiciones.

## 2. Descripción técnica

- **FMA 5.1.0** (ADR 0036): `apps/anatomy/fma` lee el OWL (208 MB) en flujo tras comprobar su
  suma y guarda en `fma_relations.json` cada relación con sus aserciones originales. Reglas de
  correspondencia: IS-A directo a la estructura genérica (el lado va al mapeo); para origen,
  inserción y uniones se sube por «parte de» hasta el hueso; para irrigación y drenaje, por
  `branch_of` hasta el vaso; para la inervación, hasta el nervio con nombre (que se incorpora sin
  modelo 3D). Las simétricas se guardan una vez; las reflexivas y las que la regla de dominio del
  proyecto no admite se excluyen con su motivo (9).
- **Cuerpo completo** (ADR 0037): `apps/anatomy/bodyparts3d` asigna a cada malla su concepto
  (listas oficiales), su estructura genérica y su grupo (antepasados IS-A en FMA, con reglas
  ordenadas). `curate_bodyparts3d_body` genera el inventario y la curación; `generate:body` el
  GLB en tres niveles; `import_bodyparts3d_body` publica y verifica el mapeo; las fichas añaden
  «Uniones (origen o inserción sin precisar)» y «Territorio de inervación (fibras sin precisar)».
- **Duplicados:** la tubería detectó cuatro archivos más con geometría idéntica a otro del mismo
  concepto; se excluyen de forma explícita y se detendría ante uno nuevo.

## 3. Archivos creados

- Backend: `apps/anatomy/fma/{__init__,release,owl,mapping}.py`,
  `apps/anatomy/bodyparts3d/{__init__,lists,body,curation}.py`, `apps/anatomy/services/sources.py`,
  comandos `extract_fma_relations`, `import_fma_relations`, `curate_bodyparts3d_body` e
  `import_bodyparts3d_body`; migraciones `assets` 0007 (PRV-0005) y 0008 (modificaciones).
- Datos: `data/fma/{fma_relations.json,fma_structures_es.json,README.md}`,
  `data/bodyparts3d/{body_nodes,body_structures,body_names_es,body_model}.json`.
- Activos: `tools/asset-pipeline/src/generate-body.ts`, `apps/web/dev-assets/bodyparts3d/cuerpo/v1/`
  (tres GLB y `ATRIBUCION.txt`).
- Pruebas: `tests/anatomy/test_fma_relations.py`, `tests/anatomy/test_bodyparts3d_body.py`,
  `tools/asset-pipeline/test/body.test.ts`, `tests/e2e/specs/body.spec.ts`.
- Documentación: ADR 0036 y 0037, `docs/performance/BODY_MEASUREMENTS.md` y este informe.

## 4. Archivos modificados

`import_bodyparts3d_skeleton` (fuentes comunes), `tests/assets/test_assets.py`, la ficha por tipo
(`sections.ts` y sus traducciones), las E2E existentes (buscan lo ficticio por su nombre, ahora que
hay más de mil estructuras reales), la CI (importa el cuerpo completo y las relaciones), y la
documentación: README, LOCAL_DEVELOPMENT, TESTING, EDITORIAL_GUIDE, ANATOMY_DATA_MODEL, LICENSING,
PROVENANCE_REGISTER, ACADEMIC_REVIEW (RA-21 a RA-23), ROADMAP y CHANGELOG.

## 5. Dependencias

Ninguna nueva: el OWL se lee con la biblioteca estándar de Python y la geometría con las
herramientas que ya usaba el esqueleto.

## 6. Comandos exactos

```powershell
docker compose exec backend python manage.py import_bodyparts3d_skeleton --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_bodyparts3d_body --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_fma_relations --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

Regenerar (requiere los archivos oficiales, que no se versionan): `curate_bodyparts3d_body
--source <carpeta> --fma <fma.owl>`, `pnpm --filter @anatomy-lab/asset-tools generate:body
--source <carpeta>` y `extract_fma_relations --source <fma.owl>`.

## 7. Código

Reglas explícitas y probadas en `apps/anatomy/fma/mapping.py` (correspondencia y exclusiones),
`apps/anatomy/bodyparts3d/body.py` (genérico, grupos y excepciones con su motivo) y
`apps/anatomy/bodyparts3d/curation.py` (tipo, sistemas, regiones y plantillas).

## 8. Funcionamiento

En el visor, «Cuerpo humano (BodyParts3D 4.0)» abre el cuerpo con todas sus capas; al quitar la
piel se ven músculos, vasos y huesos; cada malla lleva a su ficha. La ficha de un músculo muestra
origen, inserción, uniones, inervación e irrigación cuando FMA los declara; la de un nervio sin
modelo 3D, lo que inerva; la de un hueso, sus articulaciones y los músculos que se unen a él.

## 9. Pruebas

- Backend: 299 pruebas, cobertura 97,6 %; `check`, migraciones y esquema OpenAPI sin cambios.
- `pnpm verify`: formato, lint, tipos, pruebas (web 230, núcleo 104, activos 20 + 1 omitida,
  cliente 3) y build.
- E2E local en Chromium con toda la anatomía importada: 42 pruebas superadas, incluida la del
  cuerpo completo (la 43.ª, el diagnóstico temporal de Firefox, se omite en Chromium).
- CI de la PR #2 (commit `9ab74fe`, ejecución 49520180533): Backend, Frontend y las E2E de
  Chromium y WebKit superadas con toda la anatomía importada; en Firefox, 41 superadas y 2
  fallidas (la auditoría de `/learning` en los dos temas, ver «Hallazgos»).

## 10. Resultado esperado

1121 estructuras reales publicadas (147 del esqueleto, 897 del cuerpo y 77 nervios de FMA), 909
relaciones de FMA y dos activos reales (esqueleto y cuerpo completo), todo con la revisión
académica pendiente y visible.

## 11. Posibles errores

- `import_fma_relations` sin las estructuras importadas antes: omite las relaciones (lo dice en la
  salida). Orden: esqueleto, cuerpo, relaciones.
- Regenerar los GLB cambia sus sumas: el activo existente rechaza archivos distintos; un modelo
  nuevo es una versión nueva del activo.
- Equipos modestos: el cuerpo completo es pesado (ver mediciones); usar la calidad baja.

## 12. Cómo verificar que funciona

1. Ejecutar los tres comandos del punto 6.
2. Abrir <http://localhost:5173/viewer>, elegir «Cuerpo humano (BodyParts3D 4.0)» y quitar la capa
   «Piel» en la pestaña Capas.
3. Buscar «oponente del pulgar», abrir la ficha completa y seguir el enlace «Nervio mediano».
4. Ejecutar `pnpm e2e` (spec `body.spec.ts`).

## 13. Documentación actualizada

ADR 0036 y 0037, registro de procedencia (PRV-0002 y PRV-0005), README de los datos, LICENSING,
modelo de datos, guía editorial, desarrollo local, pruebas, revisión académica, hoja de ruta,
registro de cambios y mediciones.

## Hallazgos

- **Licencia de FMA:** las fuentes secundarias se contradicen (OBO Foundry: «CUSTOM»; Bioregistry:
  CC BY 4.0; BioPortal: sin licencia clara). El archivo `LICENSE` de la versión oficial es el
  texto íntegro de CC BY 4.0: es la fuente que se usa.
- **FMA es desigual:** por ejemplo, la 5.1.0 no declara el origen, la inserción ni la inervación
  del bíceps braquial; 695 aserciones de inervación apuntan a ramas sin `branch_of` hasta un nervio
  con nombre. No se completan con suposiciones.
- **BodyParts3D 4.0 es incompleta:** faltan músculos (dorsal ancho, abdominales anteriores,
  masticadores...), casi todos los nervios periféricos y la anatomía femenina; varios músculos
  vienen por cabezas o porciones.
- **Firefox en la CI:** el cierre del proceso de contenido al auditar `/learning` y la ficha con
  axe sigue sin resolverse. El diagnóstico descartó las instantáneas y las capturas de la traza, el
  momento de la auditoría, las opciones de emulación, el modo con o sin ventana, WebRender por
  software, la aceleración de capas y el motor de accesibilidad. El diagnóstico por etapas mostró
  que la inyección de axe y una regla suelta (con y sin precarga de las hojas de estilo)
  funcionan y que la auditoría completa cierra el proceso de contenido (SIGSEGV): lo provoca una
  regla concreta. En esa ejecución la auditoría de la ficha sí pasó; solo falló `/learning`. El
  diagnóstico siguiente ejecuta cada regla por separado y localiza el elemento.

## Cambios de plan y decisiones

- Un **activo único** con todos los sistemas en lugar de uno por sistema: aprovecha las capas que
  ya tiene el visor (ADR 0037, alternativa 1 queda como mejora de rendimiento).
- Los **nervios sin malla** entran como estructuras sin modelo 3D para que la inervación sea
  consultable.

## Propuestas pendientes de confirmación por el revisor académico

RA-21 (articulaciones), RA-22 (curación del cuerpo completo y de los nervios) y RA-23 (relaciones
de FMA del cuerpo completo y reglas de correspondencia).

## Decisiones pendientes del responsable del proyecto

- **Fuente para las acciones musculares** (FMA no las describe): sigue sin una fuente verificable
  compatible con el uso comercial y el trabajo asistido por IA.
- **Anatomía que BodyParts3D 4.0 no cubre** (nervios periféricos con modelo 3D, anatomía femenina,
  músculos que faltan): Z-Anatomy (CC BY-SA 4.0, PRV-0001) o modelos propios en Blender.
- Si se quiere quitar `openstax.org` de la red del entorno (ya no se usa).

## Limitaciones de la verificación

- Firefox no se puede ejecutar en el entorno de desarrollo (descarga bloqueada): su diagnóstico
  depende de la CI.
- Los FPS se midieron con WebGL por software; las mediciones en equipos de referencia siguen
  pendientes.

## Siguiente paso

Resolver el cierre de Firefox con el resultado del diagnóstico por etapas, actualizar la PR #2 y
seguir con las funcionalidades de la Fase 6 (evaluaciones), como pidió el responsable.
