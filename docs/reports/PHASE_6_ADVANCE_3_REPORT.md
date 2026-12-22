# Informe de avance 3 de la Fase 6: la anatomía que faltaba (Z-Anatomy)

> Fecha: 15 de diciembre de 2026. Decisiones del responsable del proyecto del 15-12-2026:
> «anatomía que falta, quita openstax» y, tras conocer la licencia de referencia de Z-Anatomy,
> «agrégala igual no vamos hacer distribucion comercial ahora es meramente academico lo que
> necesito es ya la anatomia». Estructura según la metodología obligatoria (sección 23). Las
> cifras proceden de la última ejecución completa en el entorno de desarrollo (Linux).

## Resumen

| Objetivo                              | Resultado                                                                                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Red del entorno sin `openstax.org`    | **Hecho.** Quedan los servidores de BodyParts3D y FMA y, con la aprobación del responsable, `docs.google.com` para leer la licencia de referencia de Z-Anatomy                                        |
| Licencia de Z-Anatomy verificada      | **Hecho.** `License.txt` remite ahora a Z-LICENSE: CC BY-SA 4.0 hasta 2026, CC BY-NC-SA 4.0 desde 2027 y, según el licenciante, compartir el código de la aplicación que integre el modelo (ADR 0038) |
| Nervios periféricos con modelo 3D     | **Hecho.** Nervios, ramos y plexos de Z-Anatomy en el modelo «Cuerpo humano (Z-Anatomy)»; 31 nervios de FMA que no tenían modelo lo tienen ahora                                                      |
| Músculos que faltaban                 | **Hecho.** Dorsal ancho, recto del abdomen, masetero, temporal y el resto de los que Z-Anatomy tiene y BodyParts3D 4.0 no                                                                             |
| Vasos, ligamentos, nódulos linfáticos | **Hecho.** 997 estructuras nuevas en total, con 2583 nodos verificados; 1263 relaciones de FMA (antes 909)                                                                                            |
| Anatomía femenina                     | **No:** ninguna fuente autorizada la tiene. Candidata por autorizar: los órganos de referencia del Human Reference Atlas (CC BY 4.0)                                                                  |
| Acciones musculares                   | **No:** sin fuente verificable (FMA no las describe)                                                                                                                                                  |

Todo el contenido nuevo se publica por el flujo de cuatro ojos con su **revisión académica
pendiente** (RA-24).

## 1. Objetivo

Cubrir la anatomía que BodyParts3D 4.0 no tiene con una fuente autorizada y verificada, sin
sustituir lo desconocido por suposiciones, y retirar de la red del entorno lo que ya no se usa.

## 2. Descripción técnica

- **Verificación de la fuente:** repositorio oficial `Z-Anatomy/models-of-human-anatomy`, revisión
  `9a4ec0a5` (14-12-2026), con las sumas SHA-256 de `Z-Anatomy.zip`, `Startup.blend`,
  `License.txt` y `TA2.csv`, y el texto de Z-LICENSE (registro de procedencia, PRV-0001).
- **Exportación:** Blender 4.0.2 con `-Y` (sin ejecutar los scripts del archivo):
  `tools/asset-pipeline/blender/export_z_anatomy.py` escribe la geometría evaluada de 3936 objetos
  (las curvas de nervios y vasos, como tubos con su grosor).
- **Un modelo propio:** la geometría de Z-Anatomy no coincide con la de la Release 4.0 (8 a 24 mm
  por hueso tras el mejor ajuste de semejanza en 26 huesos; fémur de 454 frente a 466 mm): entra
  como un cuerpo completo, coherente consigo mismo, y no como piezas sobre el de BodyParts3D.
- **Curación** (`apps/anatomy/zanatomy`, `curate_z_anatomy`): qué entra (los sistemas anatómicos,
  sin el sistema nervioso central —no se puede separar lo de «Brainder» y «White matter»—, el oído
  interno ni el riñón), el lado por el sufijo, la estructura por el concepto de FMA (etiqueta,
  sinónimo o equivalencia explícita) o por el nombre del objeto, el grupo con las reglas del cuerpo
  y los nombres españoles de la TA2 de Z-Anatomy. No se usan los términos latinos ni los códigos de
  TA2 (reutilización por confirmar, PRV-0003).
- **Modelo** (`generate:zanatomy`): GLB en tres niveles con Draco, normales por vértice y los
  tubos simplificados también en el nivel alto.
- **Importación** (`import_z_anatomy`): estructuras nuevas, activo con licencia CC BY-SA 4.0 y su
  atribución, mapeo también hacia las estructuras de BodyParts3D y revisión de los nervios que
  ganan modelo. `extract_fma_relations` incluye las estructuras nuevas.

## 3. Archivos creados

- Backend: `apps/anatomy/zanatomy/{__init__,source,ta2,inventory,curation}.py`, comandos
  `curate_z_anatomy` e `import_z_anatomy`, migración `assets` 0009 (PRV-0001) y
  `tests/anatomy/test_z_anatomy.py`.
- Datos: `apps/anatomy/data/z_anatomy/{z_anatomy_nodes,z_anatomy_structures,z_anatomy_names_es,z_anatomy_model}.json`
  y su README.
- Activos: `tools/asset-pipeline/blender/export_z_anatomy.py`, `src/generate-zanatomy.ts`,
  `src/zanatomy/export.ts`, `test/zanatomy.test.ts` y `apps/web/dev-assets/z-anatomy/cuerpo/v1/`
  (tres GLB y `ATRIBUCION.txt`).
- E2E: `tests/e2e/specs/z-anatomy.spec.ts`.
- Documentación: ADR 0038, `docs/performance/Z_ANATOMY_MEASUREMENTS.md` (con sus datos) y este
  informe.

## 4. Archivos modificados

El lector de FMA (guarda los sinónimos), las reglas de curación del cuerpo (tipos y sistema óseo
para las descripciones), `extract_fma_relations` (curación de las dos fuentes), las fuentes
bibliográficas, `fma_relations.json` y `fma_structures_es.json` (10 nervios nuevos sin modelo),
las pruebas de FMA y de procedencia, la E2E del cuerpo (el nervio mediano ya tiene modelo), la CI
(importa Z-Anatomy antes de las relaciones) y la documentación: README, LOCAL_DEVELOPMENT, TESTING,
EDITORIAL_GUIDE, LICENSING, PROVENANCE_REGISTER, PROJECT_MASTER, ACADEMIC_REVIEW (RA-23 y RA-24),
ADR 0026, ROADMAP, CHANGELOG y el informe del avance 2.

## 5. Dependencias

Ninguna nueva en el proyecto. Para regenerar el modelo hace falta Blender 4.0.2 (paquete de Ubuntu
24.04), fuera del repositorio.

## 6. Comandos exactos

```powershell
docker compose exec backend python manage.py import_bodyparts3d_skeleton --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_bodyparts3d_body --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_z_anatomy --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
docker compose exec backend python manage.py import_fma_relations --editor editora.ficticia@example.com --verifier revisor.ficticio@example.com --approver sistemas.ficticio@example.com
```

Regenerar: ver `apps/backend/apps/anatomy/data/z_anatomy/README.md` (exportación con Blender,
`curate_z_anatomy`, `generate:zanatomy` y `extract_fma_relations`).

## 7. Código

Reglas explícitas y probadas en `apps/anatomy/zanatomy/inventory.py` (selección, exclusiones con
su motivo, equivalencias y grupos) y `curation.py` (tipos, regiones de los nervios y nombres).

## 8. Funcionamiento

En el visor, «Cuerpo humano (Z-Anatomy)» abre el cuerpo con su licencia CC BY-SA 4.0 y su
atribución. Al quitar la capa de músculos se ven los nervios y los vasos; el nervio mediano se
selecciona en los dos lados y su ficha muestra lo que inerva. La ficha de una estructura ofrece
todos los modelos que la tienen.

## 9. Pruebas

- Backend: 315 pruebas, cobertura 97,2 %; Ruff, `check`, migraciones y esquema OpenAPI sin cambios.
- `pnpm verify`: formato, lint, tipos, pruebas (web 230, núcleo 104, activos 25 + 1 omitida,
  cliente 3) y build.
- E2E local en Chromium con la base de datos creada de cero en el orden de la CI: las 43 pruebas,
  incluida la de Z-Anatomy.

## 10. Resultado esperado

2097 estructuras reales publicadas (147 del esqueleto, 897 del cuerpo, 997 de Z-Anatomy y 56
nervios sin modelo 3D), 1263 relaciones de FMA y tres activos reales, todo con la revisión académica
pendiente y visible.

## 11. Posibles errores

- `import_z_anatomy` antes del cuerpo de BodyParts3D: se detiene y pide importarlo antes.
- Una revisión de Z-Anatomy distinta de la fijada: sus sumas no coinciden y la curación se
  detiene; lo publicado desde 2027 es CC BY-NC-SA 4.0 y no se puede incorporar sin decisión nueva.
- Equipos modestos: el modelo es tan pesado como el cuerpo de BodyParts3D; usar la calidad baja.

## 12. Cómo verificar que funciona

1. Ejecutar los cuatro comandos del punto 6.
2. Abrir <http://localhost:5173/viewer>, elegir «Cuerpo humano (Z-Anatomy)» y quitar la capa
   «Músculos».
3. Buscar «nervio mediano» y «latísimo del dorso» y abrir sus fichas.
4. Ejecutar `pnpm e2e` (spec `z-anatomy.spec.ts`).

## 13. Documentación actualizada

ADR 0038 (decisión y cómo se incorpora), actualización del ADR 0026, registro de procedencia
(PRV-0001), LICENSING, PROJECT_MASTER, README de los datos, guía editorial, desarrollo local,
pruebas, revisión académica (RA-24), hoja de ruta, registro de cambios y mediciones.

## Hallazgos

- **La licencia de Z-Anatomy cambió** después de la evaluación del 9-12-2026: su licencia de
  referencia añade la condición no comercial desde 2027 y la obligación, según el licenciante, de
  compartir el código de la aplicación. Se detuvo la incorporación y decidió el responsable.
- **Z-Anatomy y BodyParts3D 4.0 no se superponen:** distinta geometría (ver punto 2).
- **El sistema nervioso central de Z-Anatomy no es separable** de los componentes sin licencia: se
  excluye entero; el cerebro sigue en el modelo de BodyParts3D.
- **Z-Anatomy no tiene anatomía femenina**: su propia lista de tareas la prevé a medio plazo.

## Cambios de plan y decisiones

- **Modelo propio** en lugar de añadir piezas al cuerpo de BodyParts3D (punto 2).
- **Sin latín ni códigos de TA2:** se respeta la regla del proyecto (LICENSING) hasta confirmar la
  reutilización de TA2; las estructuras sin concepto de FMA se identifican por el nombre del
  objeto.
- **Nombres de los nervios ya publicados:** se conservan los del proyecto, con el de la TA2 de
  Z-Anatomy como sinónimo, para que el resultado no dependa del orden de importación.

## Propuestas pendientes de confirmación por el revisor académico

RA-23 (las 1263 relaciones de FMA) y RA-24 (curación del cuerpo de Z-Anatomy).

## Decisiones pendientes del responsable del proyecto

- **Anatomía femenina:** autorizar el Human Reference Atlas (CC BY 4.0, sin verificar de primera
  mano) u otra fuente; serían órganos situados en el cuerpo femenino del Visible Human, en un
  modelo propio.
- **Acciones musculares:** fuente verificable (opciones en el informe del avance 2).
- **Antes de distribuir la aplicación:** publicar los modelos de Z-Anatomy adaptados con CC BY-SA
  4.0 y, según el licenciante, el código de la aplicación; revisión legal (ADR 0038).
- Si se quiere quitar `docs.google.com` de la red del entorno (solo hizo falta para leer Z-LICENSE).

## Limitaciones de la verificación

- Firefox y WebKit se prueban en la CI (descarga bloqueada en el entorno de desarrollo).
- Los FPS se midieron con WebGL por software.
- La traducción española de la TA2 de Z-Anatomy se usa por su licencia CC BY-SA 4.0; no se ha
  podido comprobar si procede de alguna terminología española publicada con otros derechos.

## Siguiente paso

Seguir con las funcionalidades de la Fase 6 (evaluaciones), salvo que el responsable decida antes
sobre la anatomía femenina o las acciones musculares.
