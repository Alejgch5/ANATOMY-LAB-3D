# Informe de la Fase 3: Motor 3D

> Fecha: 8 de diciembre de 2026. Entregable del documento maestro: **visor 3D funcional**.
> Estructura según la metodología obligatoria (sección 23). Las cifras proceden de la última
> ejecución completa en el entorno de desarrollo (Linux).

## Resumen

| Elemento (sección 22) | Resultado                                                                                                  | Verificación                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Escena                | `SceneManager` con raíz propia; el modelo se sustituye sin liberar lo que sigue en caché                   | Pruebas unitarias y E2E                               |
| Cámara                | `CameraManager`: 6 vistas anatómicas, encuadre, campo de visión, límites según el modelo, teclado          | Pruebas unitarias (vistas, distancias, teclado) y E2E |
| Iluminación           | `LightingManager`: hemisférica, principal y de relleno ajustadas al modelo; sombras en el perfil alto      | Pruebas unitarias y revisión visual en navegador      |
| ModelLoader           | Descarga en flujo con progreso, SHA-256, cancelación, Draco/KTX2/Meshopt; carga progresiva LOW → preferido | Pruebas unitarias y E2E (decodificador Draco real)    |
| Selección             | Individual y comparación de hasta 4, desde el modelo o la lista                                            | Pruebas de núcleo, de componentes y E2E               |
| Raycasting            | Respeta visibilidad, modo fantasma, opacidad y planos; el contexto visible tapa                            | Pruebas unitarias y clic real en E2E                  |
| Capas                 | 13 capas más la de contexto, con visibilidad, opacidad y disección progresiva                              | Pruebas de núcleo, de componentes y E2E               |
| Transparencia         | Por estructura, por capa y modo fantasma                                                                   | Pruebas unitarias y de componentes                    |
| Resaltado             | Seleccionada > comparadas > puntero > relacionadas, sin tocar los materiales originales                    | Pruebas unitarias                                     |
| Controles             | camera-controls: rotación 360°, zoom hacia el cursor, desplazamiento, táctil; teclado completo             | E2E con navegador y revisión manual en Chromium       |

Las **20 funciones obligatorias** de la sección 8.2 están implementadas; la tabla que las
relaciona con el código está en [3D_ENGINE](../3D_ENGINE.md#requisitos-y-dónde-se-cumplen).
El visor solo muestra un **modelo geométrico FICTICIO**: no hay modelos anatómicos con
licencia aprobada.

## 1. Objetivo

Construir el visor 3D del producto: un motor separado de React, independiente y testeable
(sección 8.4), que cargue activos por región con LOD y compresión (sección 8.6), y una
interfaz web accesible que lo use. La Fase 4 lo conectará al contenido anatómico real.

## 2. Descripción técnica

- **`packages/viewer-core`** (ADR 0018): TypeScript sobre Three.js r187, sin React. Contiene
  los 16 componentes de la sección 8.4 más `PointerInput` y `BenchmarkRunner`, y la fachada
  `AnatomyViewer`, con comandos, estado inmutable observable y eventos. Los controles de
  cámara (camera-controls) y el analizador glTF (GLTFLoader con Draco, KTX2 y Meshopt) se
  inyectan desde `src/adapters/`.
- **Web** (`apps/web/src/features/viewer/`):
  - `/viewer` lista los modelos publicados con su licencia;
  - `/viewer/:id` abre el visor, que se descarga aparte;
  - `ViewerCanvas.tsx` monta el lienzo con React Three Fiber, con pintado bajo demanda, y el
    gizmo de orientación de Drei;
  - paneles en pestañas, selección, barra de estado y etiquetas HTML;
  - textos en español e inglés.
- **Backend:**
  - contrato 1.2.0: cada nodo del manifiesto incluye el nombre trilingüe de su estructura;
  - en desarrollo, `ANATOMY_ASSETS_BASE_URL=/dev-assets` por defecto;
  - `seed_fictitious_content`: 10 estructuras, 9 relaciones, dos archivos con tamaño y
    SHA-256, y 18 nodos mapeados.
- **Herramientas** (`tools/asset-pipeline`, ADR 0020): modelo geométrico ficticio determinista
  en dos niveles de detalle e inspección de GLB con glTF Transform.
- **Plugin de Vite** `viewerAssets`: los decodificadores Draco y Basis se sirven desde el
  propio origen y van al build con su licencia; los modelos de desarrollo se sirven en
  `/dev-assets/`, nunca en el build.
- **Rendimiento** (ADR 0021):
  - perfiles LOW, MEDIUM y HIGH;
  - calidad adaptativa con parámetros provisionales;
  - métricas de la sección 18, medición de 10 s y exportación en JSON;
  - [protocolo de medición](../performance/MEASUREMENT_PROTOCOL.md).

## 3. Archivos creados

| Ámbito             | Archivos                                                                                                                                                                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Núcleo del visor   | `packages/viewer-core/`: `src/AnatomyViewer.ts`, `src/managers/*.ts` (18 componentes), `src/{materials,metrics,quality,store,layers,types,emitter,three-utils,index}.ts`, `src/adapters/{cameraControls,gltf}.ts` y `test/*.ts` (8 archivos de prueba y dobles) |
| Web                | `apps/web/src/features/viewer/` (página, lista, lienzo, barra de estado, pestañas, etiquetas, 5 paneles, API, dispositivo, preferencias, textos y sus pruebas), `src/i18n/messages/viewer.{es,en}.ts`, `src/test/viewer.tsx`                                    |
| Plugin y licencias | `apps/web/vite-plugins/viewerAssets.ts` y su prueba, `vite-plugins/licenses/{THIRD_PARTY_NOTICES,LICENSE-Apache-2.0}.txt`                                                                                                                                       |
| Modelo ficticio    | `apps/web/dev-assets/ficticio/brazo/v1/modelo-{high,low}.glb`, `apps/backend/apps/anatomy/management/commands/fictitious_model.json`                                                                                                                            |
| Herramientas       | `tools/asset-pipeline/` (`src/{fictitiousModel,generate-fictitious,inspect,io,paths}.ts` y su prueba)                                                                                                                                                           |
| E2E                | `tests/e2e/specs/viewer.spec.ts`                                                                                                                                                                                                                                |
| Documentación      | ADR 0018-0021, `docs/performance/MEASUREMENT_PROTOCOL.md` y este informe                                                                                                                                                                                        |

## 4. Archivos modificados

- **Backend:**
  - `apps/assets/{services,api}.py` (nombre en el manifiesto);
  - `config/settings/{base,development,test}.py` (contrato 1.2.0, versión 0.3.0 y
    `ANATOMY_ASSETS_BASE_URL`);
  - `seed_fictitious_content.py` y las pruebas de activos, del comando y de salud.
- **Web:**
  - `app/routes.tsx` (rutas del visor) y `layouts/MainLayout.tsx` (enlace del visor, variante a
    pantalla completa y corrección del cierre de sesión);
  - `features/dashboard/DashboardPage.tsx` y los catálogos de textos;
  - `vite.config.ts` (plugin, cobertura y límite del fragmento del visor) y
    `tsconfig.node.json`.
- **Contrato:** `packages/api-client/openapi/schema.yaml` y `src/generated/schema.ts`.
- **Infraestructura:**
  - `docker-compose.yml` (volumen de `viewer-core`);
  - `.github/workflows/ci.yml` (núcleo, herramientas y datos ficticios antes de las E2E);
  - `pnpm-workspace.yaml` (`tools/*`) y `.env.example`.
- **E2E:** `playwright.config.ts` (WebGL por software), `landing-and-status.spec.ts` (versión
  0.3.0) y `anatomy-api.spec.ts` (comentario).
- **Versiones:** 0.3.0 en todos los paquetes y en el backend.

## 5. Dependencias

| Paquete                                           | Versión  | Licencia   | Dónde        | Motivo                                                                                                 |
| ------------------------------------------------- | -------- | ---------- | ------------ | ------------------------------------------------------------------------------------------------------ |
| `three`                                           | ^0.187.0 | MIT        | Web, núcleo  | Motor 3D del stack obligatorio                                                                         |
| `@react-three/fiber`                              | ^9.8.2   | MIT        | Web          | Stack obligatorio: lienzo y bucle de render                                                            |
| `@react-three/drei`                               | ^10.7.9  | MIT        | Web          | Stack obligatorio: gizmo de orientación (solo se empaqueta lo importado, unos 15 KiB de código fuente) |
| `camera-controls`                                 | ^3.1.2   | MIT        | Núcleo       | Rotación, zoom hacia el cursor, desplazamiento, táctil, transiciones y `fitToBox`                      |
| `@types/three`                                    | ^0.187.0 | MIT        | Desarrollo   | Tipos de Three.js                                                                                      |
| `@gltf-transform/core`, `extensions`, `functions` | ^4.5.1   | MIT        | Herramientas | Construir, optimizar (`weld`, `dedup`, `prune`, Draco) e inspeccionar GLB                              |
| `draco3dgltf`                                     | ^1.5.9   | Apache-2.0 | Herramientas | Codificador y decodificador Draco en Node                                                              |
| `@types/draco3dgltf`                              | ^1.4.3   | MIT        | Herramientas | Tipos                                                                                                  |

En los 69 paquetes de producción de la web no hay licencias copyleft. `sharp` (con `libvips`,
LGPL-3.0) solo entra en las herramientas a través de glTF Transform y no se distribuye
([LICENSING](../LICENSING.md#dependencias-de-software)).

## 6. Comandos exactos

```bash
docker compose up --build -d --wait
docker compose exec backend python manage.py seed_fictitious_content
```

```bash
pnpm install
pnpm verify
pnpm --filter @anatomy-lab/viewer-core test:coverage
pnpm --filter @anatomy-lab/web test:coverage
pnpm --filter @anatomy-lab/asset-tools test
```

```bash
docker compose exec backend pytest --cov
```

```bash
pnpm e2e
```

Visor: <http://localhost:5173/viewer>. Calidad fija: `?calidad=baja|media|alta`. Para
regenerar el modelo ficticio: `pnpm --filter @anatomy-lab/asset-tools generate:fictitious`.

## 7. Código

| Pieza                         | Archivo                                                                 |
| ----------------------------- | ----------------------------------------------------------------------- |
| Fachada                       | `packages/viewer-core/src/AnatomyViewer.ts`                             |
| Componentes de la sección 8.4 | `packages/viewer-core/src/managers/*.ts`                                |
| Apariencia por malla          | `packages/viewer-core/src/materials.ts`                                 |
| Perfiles y calidad adaptativa | `packages/viewer-core/src/quality.ts`                                   |
| Métricas                      | `packages/viewer-core/src/metrics.ts`                                   |
| Adaptadores del navegador     | `packages/viewer-core/src/adapters/{cameraControls,gltf}.ts`            |
| Lienzo de R3F                 | `apps/web/src/features/viewer/ViewerCanvas.tsx`                         |
| Página y paneles              | `apps/web/src/features/viewer/ViewerPage.tsx`, `panels/*.tsx`           |
| Decodificadores y dev-assets  | `apps/web/vite-plugins/viewerAssets.ts`                                 |
| Modelo ficticio               | `tools/asset-pipeline/src/fictitiousModel.ts`, `generate-fictitious.ts` |
| Manifiesto                    | `apps/backend/apps/assets/services.py` (`build_manifest`)               |

## 8. Funcionamiento

1. `/viewer` lista los activos publicados. Al abrir uno, la web pide el manifiesto y crea el
   núcleo del visor, que se descarga aparte con Three.js.
2. Con el lienzo listo, el núcleo descarga primero el nivel LOW (Draco) y después el que
   prefiere el perfil. Antes de mostrar cada archivo verifica su SHA-256. El registro relaciona
   cada nodo con su estructura (las pares tienen dos instancias) y deja la geometría sin
   mapear como contexto no seleccionable.
3. Las acciones del usuario son comandos del núcleo, que cambia solo visibilidad y materiales,
   nunca la geometría. Su estado inmutable se refleja en los paneles.
4. El lienzo solo pinta cuando algo cambia. Las métricas se miden en los tramos de actividad y,
   si el rendimiento es bajo de forma sostenida, la calidad baja un nivel y se anuncia.
5. El panel de selección consulta la ficha y las relaciones publicadas de la API y puede
   resaltarlas en el modelo.

## 9. Pruebas

| Suite                            | Pruebas | Resultado                                       |
| -------------------------------- | ------- | ----------------------------------------------- |
| Backend (anfitrión y contenedor) | 148     | Todas pasan; 97,57 % de cobertura               |
| Núcleo del visor                 | 93      | Todas pasan; 99,63 % sentencias, 93,76 % ramas  |
| Web                              | 135     | Todas pasan; 97,55 % sentencias, 90,61 % ramas  |
| Herramientas 3D                  | 7       | Todas pasan (incluida la regeneración idéntica) |
| Cliente de la API                | 3       | Todas pasan                                     |
| E2E (stack de Docker)            | 7       | Todas pasan, 2 del visor con WebGL real         |

Otras comprobaciones ejecutadas: Ruff, `check --fail-level WARNING`, migraciones al día,
esquema OpenAPI y tipos generados sin cambios pendientes, `pnpm verify` (formato, lint, tipos,
pruebas y build), `actionlint` y `docker compose config`.

**Verificación manual en Chromium con WebGL** (script de Playwright, 1280 × 800, y vista móvil
Pixel 7): carga progresiva, clic en el modelo, disección, comparación con Ctrl, contexto no
seleccionable, `Esc`, plano sagital, etiquetas sin solapes, medición y métricas, sin errores en
la consola. Solo queda el aviso de `THREE.Clock`, que emite React Three Fiber. Las capturas
sirvieron para corregir varios defectos (ver «Hallazgos»).

## 10. Resultado esperado

En <http://localhost:5173/viewer> aparece el modelo «[FICTICIO] Modelo de ejemplo del brazo».
Al abrirlo:

- se ven dos miembros con piel y el aviso de contenido ficticio;
- girar, acercar y desplazar responde con ratón, táctil y teclado;
- un clic selecciona la piel y muestra sus datos;
- al retirar capas aparecen la fascia, el músculo, los vasos, el nervio, los huesos y la
  articulación;
- los planos cortan el modelo;
- las etiquetas siguen a cada miembro;
- el panel «Rendimiento» mide y exporta las métricas.

## 11. Posibles errores

| Síntoma                                           | Causa                                                  | Solución                                                                      |
| ------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| «Todavía no hay modelos 3D publicados»            | Faltan los datos ficticios                             | `seed_fictitious_content`                                                     |
| «El servidor no entregó el archivo del modelo»    | `ANATOMY_ASSETS_BASE_URL` no apunta a `/dev-assets`    | Ajustar `.env` y reiniciar el backend ([guía](../setup/LOCAL_DEVELOPMENT.md)) |
| «El archivo descargado no coincide con su suma…»  | GLB regenerado sin recrear los datos                   | `seed_fictitious_content --reset`                                             |
| «Tu navegador o tu dispositivo no admite WebGL»   | Aceleración por hardware desactivada o GPU sin soporte | Activarla o usar otro navegador                                               |
| Las E2E del visor fallan con «0 de 0 estructuras» | La base de datos de las E2E no tiene datos ficticios   | Ejecutar el comando antes de `pnpm e2e` (la CI ya lo hace)                    |
| Aviso `THREE.Clock … deprecated` en la consola    | React Three Fiber 9.8 usa una clase obsoleta de r187   | Inocuo; desaparecerá al actualizar R3F                                        |

## 12. Cómo verificar que funciona

1. `docker compose up --build -d --wait` y
   `docker compose exec backend python manage.py seed_fictitious_content`.
2. Abre <http://localhost:5173/viewer>, elige el modelo y comprueba los puntos de la
   sección 10.
3. En «Rendimiento», pulsa «Medir el rendimiento (10 s)» y «Exportar las métricas (JSON)».
4. Ejecuta las pruebas de la sección 6.

## 13. Documentación actualizada

- **Nueva:** ADR [0018-0021](../decisions/README.md),
  [protocolo de medición](../performance/MEASUREMENT_PROTOCOL.md) y este informe.
- **Actualizada:**
  - [3D_ENGINE](../3D_ENGINE.md) (de borrador a motor implementado);
  - [ARCHITECTURE](../ARCHITECTURE.md), [API_SPECIFICATION](../API_SPECIFICATION.md) (contrato
    1.2.0) y [DESIGN_SYSTEM](../DESIGN_SYSTEM.md) (distribución y colores del visor);
  - [TESTING](../TESTING.md), [SECURITY](../SECURITY.md) y [LICENSING](../LICENSING.md);
  - el [registro de procedencia](../licensing/PROVENANCE_REGISTER.md);
  - [DEPLOYMENT](../DEPLOYMENT.md), [ROADMAP](../ROADMAP.md) y
    [PROJECT_MASTER](../PROJECT_MASTER.md);
  - [CONTRIBUTING](../CONTRIBUTING.md), [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md),
    [CHANGELOG](../CHANGELOG.md) y el README.

## Hallazgos corregidos durante la fase

| Hallazgo                                                                                                                                          | Corrección                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Un fallo inesperado al preparar un modelo dejaba el visor «listo» con el modelo a medias (lo detectó una prueba)                                  | El cargador rechaza lo que no es una escena 3D y el núcleo retira el modelo; pruebas de regresión |
| El paquete principal pesaba 888 KB: la lista de modelos importaba valores del núcleo y arrastraba Three.js                                        | Esos valores salen a otro módulo; el paquete principal vuelve a 417 KB sin Three.js               |
| El build copiaba los decodificadores dos veces (unos 2 MB sin usar)                                                                               | El plugin elimina las copias que Three.js referencia por su cuenta                                |
| Las rutas de los decodificadores que Three.js resuelve con `import.meta.url` devuelven la página de la aplicación en desarrollo con pnpm          | Ruta propia `/decoders/` en desarrollo y en el build                                              |
| Los decodificadores Apache 2.0 se distribuían sin su licencia                                                                                     | El build incluye `THIRD_PARTY_NOTICES.txt` y `LICENSE-Apache-2.0.txt`                             |
| React Three Fiber fijaba `PCFSoftShadowMap`, que Three.js r187 ya no admite (aviso en consola)                                                    | Sombras explícitas en el lienzo                                                                   |
| Las etiquetas de las estructuras pares flotaban en el plano medio; con «Todas» se solapaban y aparecían en la mitad cortada                       | Una etiqueta por instancia, sin solapes y oculta en la parte recortada                            |
| **Error previo (Fase 1):** cerrar sesión desde `/app` podía llevar a `/login?next=/app` (carrera entre la navegación y el borrado de la sesión)   | Navegación confirmada al momento (`flushSync`); la E2E del recorrido de cuenta lo cubre           |
| `@types/three` declara con la clase `WebGLProgram` de Three.js el programa que recibe `onShaderError`, aunque Three.js entrega el nativo de WebGL | Firma compatible con ambos                                                                        |
| La pestaña «Rendimiento» y los filtros quedaban cortados; en móvil se truncaba la atribución de la licencia                                       | Pestañas compactas, filtros apilados y atribución completa                                        |

## Cambios de plan y decisiones

- **Relaciones en el visor (función 13):** estaban previstas para la integración de la Fase 4,
  pero la API ya existía, así que se integran en esta fase.
- **Calidad adaptativa propia** en lugar del `PerformanceMonitor` de Drei: con el pintado bajo
  demanda, Drei interpreta el reposo como lentitud (ADR 0021).
- **Gizmo indicativo:** el clic del gizmo de Drei anima la cámara por su cuenta y chocaría con
  camera-controls; las vistas son botones accesibles.
- **Componentes añadidos a los 16 de la sección 8.4** (**propuesta**): `PointerInput` y
  `BenchmarkRunner`, para mantener la fachada pequeña y probar el puntero y la medición.

## Propuestas pendientes de confirmación por el revisor anatómico

1. Orden de disección por defecto (ADR 0019) y si debe definirse por región.
2. Capa de los tipos sin capa por defecto (`TISSUE`, `COMPARTMENT`...). La piel ficticia
   la fija explícitamente.

## Decisiones pendientes del responsable del proyecto

1. **Restablecimiento de la contraseña y verificación del correo en la Fase 5:** lo propuse
   en la Fase 2 y sigue sin respuesta.
2. Revisor anatómico y modelos con licencia (siguen bloqueando el contenido real).
3. Dispositivos de referencia para el [protocolo de medición](../performance/MEASUREMENT_PROTOCOL.md).
4. Abrir una pull request hacia `main` para que se ejecute la CI en GitHub (no la abro sin tu
   indicación).

## Limitaciones de la verificación

1. **Rendimiento en dispositivos reales:** no se ha medido. En este entorno la WebGL es por
   software (SwiftShader). Por ejemplo, la medición de 10 s dio 16 FPS de media en HIGH con
   sombras y 58 FPS en LOW. Esas cifras **no son representativas** y no se han usado para
   fijar ningún valor.
2. **Navegadores:** solo se ha probado Chromium (escritorio y emulación de Pixel 7). Faltan
   Safari (iOS y macOS) y Firefox.
3. **Accesibilidad:** cubierta con pruebas automáticas de roles, nombres y teclado. Falta la
   revisión con lectores de pantalla reales y la auditoría con axe (prevista).
4. **KTX2 y Meshopt:** están configurados, pero el modelo ficticio no tiene texturas ni usa
   Meshopt, así que no se han ejercitado.
5. **Windows 11, `apt-get` del Dockerfile del backend y GitHub Actions:** las mismas
   limitaciones que en las Fases 1 y 2. La CI se ha reproducido paso a paso en local, pero no
   se ha ejecutado en GitHub.

## Siguiente paso

**Fase 4 (Integración)**, tras tu autorización: atlas conectado a la base de datos, ficha
anatómica completa en el visor, buscador, navegación y la primera demostración de la sección 25. Para que esa demostración use contenido real, hace falta en paralelo:

- identificar al revisor anatómico;
- aprobar al menos una fuente de modelos 3D;
- fijar los dispositivos de referencia.
