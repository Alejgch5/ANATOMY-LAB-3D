# Licencias y procedencia

> Estado (16-12-2026): material de terceros incorporado, con su procedencia verificada y su
> atribución: **BodyParts3D 4.0** (CC BY 4.0: esqueleto y cuerpo completo; ADR 0033 y 0037),
> **FMA 5.1.0** (CC BY 4.0: relaciones y nombres ingleses; ADR 0036), **Z-Anatomy** (CC BY-SA
> 4.0, para uso académico: el cuerpo con la anatomía que BodyParts3D no tiene; ADR 0038) y el
> **Human Reference Atlas** (CC BY 4.0: el cuerpo femenino, con su copia de Uberon; ADR 0039). Además
> están el modelo geométrico y el esquema FICTICIOS que genera el propio proyecto. Ningún texto
> ni terminología de terceros más allá de esos nombres. Este documento no es asesoramiento
> jurídico: las conclusiones marcadas requieren revisión legal antes de distribuir la aplicación
> o de lanzar planes de pago.

## Licencia del repositorio

`package.json` declara `"license": "UNLICENSED"`: el código es privado y todos los
derechos están reservados. No hay archivo `LICENSE`. **Decisión pendiente** del responsable
del proyecto (código propietario o abierto); condiciona si se aceptan contribuciones
externas y con qué acuerdo.

## Dependencias de software

Revisión del 8 de diciembre de 2026, al cierre de la Fase 3 (`pnpm licenses list` y
metadatos de los paquetes de Python instalados en el contenedor del backend). La Fase 4 (9 de
diciembre de 2026) no añadió dependencias: `pnpm licenses list --prod` da las mismas licencias.

| Ámbito                                                                     | Licencias encontradas                                                                                                 | Observaciones                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web, producción (69 paquetes con el visor 3D)                              | MIT (60), Apache-2.0 (5), ISC (3), BSD-3-Clause (1)                                                                   | React, React Router, TanStack Query, Zustand, openapi-fetch, Three.js, React Three Fiber, Drei y camera-controls son MIT. Los Apache-2.0 (`@mediapipe/tasks-vision`, `hls.js`, `@dimforge/rapier3d-compat`, `draco3d`, `promise-worker-transferable`) son dependencias de Drei o de sus tipos que no entran en el paquete: solo se importan el gizmo y sus piezas |
| Decodificadores distribuidos (`dist/decoders/`)                            | Apache-2.0                                                                                                            | Draco (Google LLC) y Basis Universal (Binomial LLC), sin modificar. El build incluye `THIRD_PARTY_NOTICES.txt` y `LICENSE-Apache-2.0.txt` junto a ellos (exigencia de la licencia al redistribuir)                                                                                                                                                                |
| Herramientas de activos (`tools/asset-pipeline`, no se distribuyen)        | MIT, Apache-2.0, LGPL-3.0-or-later                                                                                    | glTF Transform (MIT), `draco3dgltf` (Apache-2.0) y `sharp` (Apache-2.0), que enlaza `libvips` (LGPL-3.0-or-later). Solo se usan en desarrollo para generar e inspeccionar GLB: no forman parte de la web ni del backend                                                                                                                                           |
| JavaScript, todo el espacio de trabajo (342 paquetes con las herramientas) | MIT, Apache-2.0, ISC, BSD-2/3-Clause, BlueOak-1.0.0, MPL-2.0, Python-2.0, CC-BY-4.0, LGPL-3.0-or-later, MIT o CC0-1.0 | Lo que no es MIT procede de herramientas de compilación, pruebas y activos, que no se distribuyen. MPL-2.0 (`lightningcss` y, desde la Fase 5, `axe-core` y `@axe-core/playwright`, solo en las E2E) y CC-BY-4.0 (datos de `caniuse-lite`) no imponen obligaciones al uso como herramienta                                                                        |
| Backend (Python)                                                           | BSD, MIT, Apache-2.0, PSF-2.0, LGPL-3.0                                                                               | `psycopg` es LGPL-3.0: compatible con su uso como biblioteca sin modificar. Si se distribuyen imágenes Docker a terceros, incluir su aviso de licencia                                                                                                                                                                                                            |
| PostgreSQL                                                                 | PostgreSQL License (permisiva)                                                                                        |                                                                                                                                                                                                                                                                                                                                                                   |
| Redis 7.4 (imagen `redis:7-alpine`)                                        | RSALv2 / SSPLv1 (no OSI)                                                                                              | Permite el uso interno como caché y cola. **Revisión legal** antes de producción; alternativas: Redis administrado o Valkey (BSD), compatibles con el protocolo                                                                                                                                                                                                   |

Fase 6: las herramientas de activos añaden `meshoptimizer` (MIT) para simplificar los niveles
de detalle del esqueleto; el adaptador de correo de Resend usa la biblioteca estándar de
Python y no añade dependencias.

Fase 10 (22-12-2026): el backend añade `whitenoise` (MIT) y `sentry-sdk` (MIT), que trae
`urllib3` (MIT) y `certifi` (MPL-2.0, usado sin modificar como biblioteca: no añade
obligaciones). La imagen web parte de la imagen oficial de Nginx (Alpine; Nginx tiene licencia
BSD-2-Clause) y **no incluye los mapas de código** (`*.map`): el código fuente, privado
(`UNLICENSED`), no se publica con la web, mientras que los avisos de los decodificadores sí se
sirven. Las imágenes se construyen para el propio despliegue y no se distribuyen a terceros; si
se distribuyeran, habría que incluir los avisos de licencia (p. ej., el de `psycopg`).

**Pendiente** (propuesta, no hecha en la Fase 10): comprobación automática de licencias en la
CI con una lista de licencias permitidas. La CI de la Fase 10 audita las vulnerabilidades de
las dependencias, no sus licencias.

## Fuentes de contenido evaluadas

Fuentes que el documento maestro pide evaluar (sección 14). Ninguna está incorporada. El
detalle y su estado están en el [registro de procedencia](licensing/PROVENANCE_REGISTER.md).
El responsable del proyecto decidió el 9-12-2026 investigar Z-Anatomy y BodyParts3D como
fuentes iniciales de modelos y prepararlos con Blender
([ADR 0026](decisions/0026-fuentes-de-activos-3d-y-preparacion-con-blender.md)).

| Fuente                                                                                                      | Uso posible                                         | Licencia (revisión preliminar)                                                                                                                      | Riesgos y verificaciones pendientes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy)                                           | Modelos 3D y traducción española de las estructuras | CC BY-SA 4.0 hasta 2026 y CC BY-NC-SA 4.0 desde 2027, según su documento de referencia Z-LICENSE (verificado el 15-12-2026)                         | Incorporado para uso académico el 15-12-2026 como «Cuerpo humano (Z-Anatomy)» ([ADR 0038](decisions/0038-z-anatomy-para-la-anatomia-que-falta.md)): solo la revisión anterior a 2027, sin el sistema nervioso central ni los componentes no comerciales o sin licencia; el modelo adaptado se distribuye con CC BY-SA 4.0 y su atribución se muestra en el visor. Los nombres en español vienen de su TA2 (traducción de Carlos Torres Villar, contenido de Z-Anatomy con CC BY-SA 4.0); no se usan sus términos latinos ni sus códigos de TA2. Según el licenciante, integrar el modelo en una aplicación obliga a compartir el modelo modificado y el código de la aplicación al distribuirla |
| [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html)                              | Modelos 3D (con identificadores FMA)                | **CC BY 4.0**, verificada el 13-12-2026 ([lic.html](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)); uso autorizado por el responsable | Activos reales: el esqueleto (ADR 0033) y el cuerpo completo (ADR 0037), con la atribución en el visor y en `ATRIBUCION.txt` junto a cada GLB. Solo la Release 4.0: los archivos antiguos tenían otra licencia                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| [FMA](http://sig.biostr.washington.edu/share/downloads/fma/release/latest/) (Foundational Model of Anatomy) | Relaciones anatómicas (ontología)                   | **CC BY 4.0**, verificada el 15-12-2026 (archivo `LICENSE` de la versión 5.1.0); uso decidido por el responsable                                    | Fuente de las relaciones (ADR 0036) de todo el cuerpo y de los nombres ingleses del cuerpo completo (ADR 0037). Atribución en cada cita de la base de datos y en `apps/backend/apps/anatomy/data/fma/README.md`; no se usan sus términos latinos de TA                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| [Human Reference Atlas](https://humanatlas.io/) (3D Reference Organ Set for United, Female; Uberon)         | Modelo 3D del cuerpo femenino y su correspondencia  | **CC BY 4.0**, verificada el 16-12-2026 (ficha JSON-LD de la versión v1.10 y `graph.json`; la copia de Uberon v20261105 del HRA, también CC BY 4.0) | Incorporado el 16-12-2026 como «Cuerpo femenino (Human Reference Atlas)» ([ADR 0039](decisions/0039-human-reference-atlas-para-la-anatomia-femenina.md)), con su atribución en el visor; sin la placenta (fuera del cuerpo) ni el nódulo linfático (datos de ratón). El cerebro procede del atlas de Allen (CC BY 4.0 desde su versión 1.3, según el HRA); la mama es un modelo esculpido. De Uberon solo se usan sus referencias cruzadas a FMA, sus etiquetas y sus sinónimos                                                                                                                                                                                                                 |
| Terminologia Anatomica (TA2, FIPAT)                                                                         | Terminología latina e inglesa, códigos              | Por confirmar                                                                                                                                       | Confirmar condiciones de reutilización de términos y códigos. Las traducciones al español tienen derechos propios: no copiarlas sin permiso                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| [OpenStax](https://openstax.org/) (Anatomy and Physiology 2e)                                               | Textos e imágenes de apoyo                          | **CC BY-NC-SA 4.0** (verificada el 14-12-2026)                                                                                                      | **No usar:** no comercial y prohíbe ingerir el libro en modelos de lenguaje sin permiso escrito                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| [PubMed](https://pubmed.ncbi.nlm.nih.gov/)                                                                  | Localizar y citar bibliografía                      | No es una licencia de contenido                                                                                                                     | Solo para referencias: los resúmenes y artículos conservan los derechos de sus editoriales                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Reglas para incorporar material

Antes de incorporar cualquier modelo, imagen o texto de terceros (sección 14):

1. Identificar al autor.
2. Identificar la fuente.
3. Revisar la licencia (texto y versión exactos).
4. Identificar las restricciones.
5. Registrar la atribución exigida.
6. Registrar las modificaciones que haremos.
7. Determinar si permite uso comercial.
8. Determinar si exige compartir las adaptaciones (SA).
9. Registrar la versión o fecha del material.
10. Aprobar la incorporación (responsable del proyecto y, si procede, revisión legal).

Por decisión del responsable (9-12-2026), cada activo documenta además sus **permisos de
redistribución**: la web y las aplicaciones envían los archivos a cada dispositivo. El sistema
exige determinarlos y describir las modificaciones para aprobar el material, y no aprueba un
activo cuyo material no permita el uso comercial y la redistribución. **No se incorporan
activos con licencia desconocida.**

Además:

- No se asume que un modelo gratuito permite uso comercial.
- No se incorporan modelos de plataformas comerciales sin autorización escrita.
- Sin entrada **aprobada** en el registro de procedencia, el material no entra en el
  repositorio, en el almacenamiento ni en la base de datos.
- Los archivos fuente pesados (`assets/anatomy/**/source/`) no se guardan en git: se
  conservan en el almacenamiento del proyecto junto con su licencia y su registro.
- **Blender** prepara y optimiza los modelos. Según [blender.org](https://www.blender.org/about/license/),
  la GPL se aplica al programa y no a lo que se crea con él: los modelos preparados siguen
  sujetos a la licencia de su fuente. La versión de Blender y las operaciones aplicadas se
  registran como modificaciones.

## Compartir igual (SA) y modelo de negocio

Si se adoptan modelos CC BY-SA (p. ej., Z-Anatomy; BodyParts3D 4.0 es CC BY 4.0, sin
compartir igual):

- Las adaptaciones (modelos limpiados, segmentados u optimizados) deben publicarse con la
  misma licencia o una compatible.
- La licencia **prohíbe aplicar medidas tecnológicas** (p. ej., cifrado o DRM) que impidan
  ejercer los derechos que concede. Afecta al contenido PLUS y a las descargas sin conexión
  (Fase 7) si incluyen esos modelos.
- Cobrar por un servicio no está prohibido por sí mismo, pero el diseño del plan PLUS debe
  revisarse legalmente antes de cobrar.

**Diseño de la Fase 9** ([ADR 0048](decisions/0048-planes-y-permisos-premium.md) y
[0049](decisions/0049-suscripciones-y-pagos.md)), pendiente de esa revisión legal:

- Plus **no bloquea ningún modelo 3D, ficha ni archivo de terceros**: el visor, los modelos
  (BodyParts3D, Z-Anatomy, Human Reference Atlas) y las fichas son iguales en todos los planes.
  Lo que es Plus son actividades educativas propias (`access: PLUS`) y funciones del servicio
  (estadísticas avanzadas), nunca el material con licencia SA.
- No hay cifrado, DRM ni otra medida tecnológica sobre los modelos: los paquetes sin conexión
  siguen siendo públicos y llevan las muestras de las actividades Plus, no los modelos de otra
  forma.
- Hoy **no se cobra nada**: el cobro está desactivado por defecto (`BILLING_ENABLED`) y solo
  existe el proveedor simulado de desarrollo. Antes de activar un proveedor real hay que
  confirmar este diseño con la revisión legal, en especial para Z-Anatomy (CC BY-SA 4.0), que
  el responsable incorporó para un uso académico sin distribución comercial.
- La atribución debe mostrarse en la aplicación: créditos generales y atribución de cada
  modelo en el visor (generada desde el registro).

Esto es coherente con un principio del documento maestro: el contenido anatómico
fundamental no se bloquea tras una suscripción.

## Contenido propio y generado por IA

- **Decisión pendiente:** licencia de los textos y fichas propios (propietaria o abierta).
  Un texto adaptado de una fuente SA hereda su licencia.
- El contenido generado o asistido por IA no es una fuente anatómica: pasa el flujo
  editorial completo con revisión humana. Las condiciones del proveedor de IA del tutor se
  revisarán al elegirlo.
- Iconos: propios (`apps/web/src/components/icons.tsx`). Tipografía: fuentes del sistema
  (no se distribuyen).
- **Modelo geométrico ficticio** (`apps/web/dev-assets/`): lo genera el propio proyecto con
  `tools/asset-pipeline` a partir de primitivas, sin material de terceros. Lleva la marca
  FICTICIO, no representa anatomía real, solo se sirve en desarrollo y pruebas, y nunca se
  aprueba en producción (ADR 0020).
- **Esquema ficticio** (`apps/web/dev-assets/ficticio/brazo/v1/esquema-anterior.png`, Fase 5):
  PNG de rectángulos de colores con una leyenda, generado con aritmética exacta por
  `tools/asset-pipeline` (`fictitiousImage.ts`), sin material de terceros ni fuentes
  tipográficas. Mismas condiciones que el modelo: marca FICTICIO, solo desarrollo y pruebas.
- **Textos de las actividades ficticias** (dos lecciones, un recorrido y una disección):
  redactados para el proyecto y marcados FICTICIO; no son contenido didáctico validado y la
  disección **no es un protocolo de disección**.

## Registro central de procedencia

- Desde la Fase 2, la **fuente de verdad es la base de datos** (`provenance_records`). Se
  gestiona en la administración: _Activos 3D y procedencia → Registro de procedencia_.
  [docs/licensing/PROVENANCE_REGISTER.md](licensing/PROVENANCE_REGISTER.md) es una copia
  legible del estado al cierre de cada fase.
- Las 4 fuentes de la Fase 1 están sembradas como `EN EVALUACIÓN`. Ninguna está aprobada.
- La aplicación hace cumplir las reglas:
  - solo un administrador del sistema aprueba;
  - solo se aprueba con los 10 pasos completos;
  - un activo solo se aprueba si su procedencia está aprobada y permite el uso comercial;
  - retirar una procedencia retira sus activos;
  - el material ficticio nunca se aprueba en producción.
- La atribución exigida viaja con cada activo en la API y en el manifiesto del visor.
