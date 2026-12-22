# Informe de la Fase 7: Aplicación móvil

> Fechas: 21 y 22 de diciembre de 2026. Entregable del documento maestro: **aplicación móvil
> funcional** («React Native. Navegación. Visor. Descargas. Sincronización»). El responsable
> autorizó la fase el 21-12-2026. Estructura según la metodología obligatoria (sección 23).
>
> **Estado: en curso.** Todo lo funcional está hecho y probado en Android. En iOS pasan 5 de los
> 8 flujos en la última ejecución completa. Las correcciones de los otros tres están subidas,
> pero GitHub no ha asignado ejecutor de macOS en los dos últimos intentos (falta de capacidad).
> La fase se dará por terminada cuando pasen en iOS.

## Resumen

| Requisito (documento maestro)                                                     | Resultado                                                                                                                                                             | Detalle                                                |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| React Native con Expo y TypeScript                                                | **Hecho.** Expo SDK 58, React Native 0.88, expo-router, TypeScript estricto                                                                                           | `apps/mobile`                                          |
| Experiencia 3D diseñada y probada para React Native; Unity solo con justificación | **Hecho.** Spike medido: el núcleo de la web en una WebView (`viewer-bridge`); React Three Fiber para navegador no funciona en React Native y nada justifica Unity    | ADR 0041, [mediciones](../performance/MOBILE_SPIKE.md) |
| Navegación táctil y fichas anatómicas                                             | **Hecho.** Pestañas, atlas con búsqueda, sistemas y regiones, fichas por tipo con relaciones                                                                          | —                                                      |
| Exploración 3D                                                                    | **Hecho.** Visor táctil: tocar para seleccionar, aislar, capas, vistas, ficha desde la selección                                                                      | ADR 0041                                               |
| Cuestionarios                                                                     | **Hecho.** Evaluaciones publicadas, casos clínicos y práctica libre: opción múltiple, identificación tocando el modelo y spotter con estaciones                       | ADR 0040                                               |
| Progreso académico                                                                | **Hecho.** Panel de progreso y actividades guiadas con la escena de cada paso                                                                                         | —                                                      |
| Contenido descargable (módulo 12)                                                 | **Hecho.** Paquetes por modelo: descarga comprobada (SHA-256), control de versiones, gestión del espacio, borrado y caché                                             | ADR 0043                                               |
| Sincronización                                                                    | **Hecho.** Cola de progreso idempotente por usuario; envío al recuperar la conexión                                                                                   | ADR 0043                                               |
| Almacenamiento seguro de credenciales                                             | **Hecho.** Refresh token en el llavero (solo en el dispositivo); access token en memoria                                                                              | ADR 0042                                               |
| Pruebas en Android                                                                | **Hecho.** 8 de 8 flujos de Maestro con la app release en el emulador (API 35), en dos ejecuciones seguidas                                                           | ADR 0044                                               |
| Pruebas en iOS                                                                    | **En curso.** 5 de 8 flujos en el simulador (iOS 26.5) en la última ejecución completa; las correcciones de los otros tres esperan un ejecutor de macOS               | ADR 0044                                               |
| Pruebas de memoria                                                                | **Hecho** en el emulador y en el simulador, con el visor abierto (sección 9); en teléfonos reales, cuando se fijen los dispositivos de referencia                     | ADR 0044                                               |
| Pruebas de interacción táctil                                                     | **Hecho.** Toques y arrastres en el visor, pestañas, listas, formularios y botones; completas en Android y, salvo el recorrido guiado y las descargas, también en iOS | ADR 0044                                               |

## 1. Objetivo

Entregar una aplicación Android e iOS funcional: navegación táctil, fichas, exploración 3D,
cuestionarios, progreso, contenido descargable y sincronización, con la experiencia 3D diseñada
y probada para React Native, credenciales en almacenamiento seguro y pruebas en Android, en iOS,
de memoria y de interacción táctil, sin servicios de pago.

## 2. Descripción técnica

- **Spike del visor** (ADR 0041): React Native 0.88 no tiene `Worker` (lo exige el decodificador
  Draco de three.js), así que React Three Fiber para navegador no sirve tal cual. El núcleo de la
  web (`viewer-core`) corre en una WebView con una página local (`packages/viewer-bridge`) y un
  protocolo tipado; la interfaz es nativa. Mediciones en `performance/MOBILE_SPIKE.md`.
- **Backend para clientes nativos** (contrato 1.7.0, compatible): sesión nativa con el refresh
  token en el cuerpo (ADR 0042), paquetes sin conexión por modelo 3D con versión de contenido por
  SHA-256 y sincronización idempotente del progreso (ADR 0043).
- **App Expo** (`apps/mobile`): expo-router con pestañas, TanStack Query y Zustand, i18n tipado
  en español e inglés, tema claro y oscuro con los tokens del sistema de diseño, objetivos
  táctiles de 44 pt; dominio compartido con la web en `packages/anatomy-domain`.
- **Sin conexión**: lecturas con respaldo local, paquetes comprobados con SHA-256, caché del
  visor con los dos últimos modelos abiertos y cola de progreso por usuario.
- **Pruebas nativas** (ADR 0044): flujo de CI con el emulador de Android y el simulador de iOS,
  flujos táctiles de Maestro, memoria con el visor abierto y una parte sin servidor.

## 3. Archivos creados

- `apps/mobile`: la app completa (pantallas en `app/`, componentes, funciones por área,
  almacenamiento sin conexión, servicios, estado, i18n, pruebas, dobles de los módulos nativos y
  flujos de Maestro en `e2e/`).
- `packages/viewer-bridge` (página del visor para la WebView y protocolo) y
  `packages/anatomy-domain` (dominio compartido con la web y datos FICTICIOS de prueba).
- Backend: `apps/accounts/native_views.py`, la app `apps/offline`, `apps/progress/sync.py`,
  `apps/anatomy/api/cards.py`, la migración `progress/0003_offline_sync_events` y sus pruebas.
- CI: `.github/workflows/mobile.yml`.
- ADR 0041 a 0044 y `docs/performance/MOBILE_SPIKE.md`.

## 4. Archivos modificados

- Backend: cuentas (registro e inicio de sesión compartidos con la sesión nativa), progreso
  (fechas que no retroceden), ajustes (contrato 1.7.0) y traducciones.
- `packages/viewer-core`: tolerancia de clic por tipo de puntero y `LoadingManager` en el
  analizador glTF.
- `packages/api-client`: esquema y tipos regenerados.
- Web: usa el dominio compartido (sin cambios de comportamiento).
- CI principal: pruebas del dominio, del puente y de la app, y empaquetado de la app.
- Documentación (sección 13).

## 5. Dependencias

- App (versiones del SDK 58 de Expo): expo, expo-router, react-native, react-native-webview,
  expo-file-system, expo-secure-store, expo-crypto, expo-network, expo-localization,
  expo-system-ui y las bibliotecas de navegación que fija el SDK; TanStack Query y Zustand, como
  la web. Pruebas: jest-expo y React Native Testing Library.
- CI: Maestro 2.14.0 (instalado por su script oficial), reactivecircus/android-emulator-runner y
  gradle/actions/setup-gradle.
- Ningún servicio de pago ni cuenta externa.

## 6. Comandos exactos

```bash
pnpm --filter @anatomy-lab/mobile start      # desarrollo con Metro
pnpm --filter @anatomy-lab/mobile test       # Jest
pnpm --filter @anatomy-lab/mobile export     # paquetes Hermes de Android e iOS
pnpm --filter @anatomy-lab/viewer-bridge build
APP_VARIANT=e2e pnpm exec expo prebuild      # proyectos nativos de la variante de pruebas
```

Las pruebas en Android e iOS las ejecuta el flujo «App móvil (Android e iOS)» de la CI
(`apps/mobile/e2e/run-flows.sh`).

## 7. Código

Documentado en los módulos, en los ADR 0041 a 0044 y en `apps/mobile/README.md`.

## 8. Funcionamiento

La app abre en el atlas (búsqueda, sistemas, regiones y fichas). La pestaña Modelos abre el
visor táctil con los modelos publicados: tocar selecciona, la ficha se abre desde la selección,
y hay aislar, capas, vistas y «Mostrar todo». Aprender reúne las actividades guiadas, con la
escena de cada paso en el visor, y, con sesión, las evaluaciones, los casos clínicos y la práctica
libre. Progreso muestra el panel del estudiante. En Cuenta están la sesión, el idioma, el tema,
la calidad del visor y Descargas: paquetes por modelo, espacio usado, estado de la
sincronización y borrado. Sin conexión siguen disponibles el atlas, las fichas, los modelos y
las actividades descargadas, y el progreso se guarda en una cola que se envía al recuperar la
conexión.

## 9. Pruebas

| Suite                                     | Resultado al cerrar la fase                                                                                                                                                            |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend                                   | 419 pruebas, 97,27 % de cobertura                                                                                                                                                      |
| Web                                       | 240 pruebas                                                                                                                                                                            |
| Núcleo del visor                          | 105 pruebas                                                                                                                                                                            |
| Dominio compartido (`anatomy-domain`)     | 15 pruebas                                                                                                                                                                             |
| Puente del visor (`viewer-bridge`)        | 24 pruebas, 97,9 % de cobertura                                                                                                                                                        |
| App (Jest y React Native Testing Library) | 118 pruebas, 81,77 % de sentencias                                                                                                                                                     |
| E2E de la web                             | 48 por navegador en la CI (Chromium, Firefox y WebKit)                                                                                                                                 |
| Android (emulador, Maestro)               | 8 de 8 flujos en las ejecuciones 50932969024 y 50941977281                                                                                                                             |
| iOS (simulador, Maestro)                  | 5 de 8 en la última ejecución completa (50932969024): pasan arranque, atlas, los dos visores y reconexión; fallan el recorrido guiado y las descargas, y sin conexión depende de ellas |

Memoria con el visor abierto (CI, dispositivos virtuales con WebGL por software):

| Plataforma (medida)                 | Modelo en el visor                       | App       | WebView o WebKit |
| ----------------------------------- | ---------------------------------------- | --------- | ---------------- |
| Android 15, emulador Pixel 7 (PSS)  | FICTICIO de desarrollo                   | 131,5 MiB | 76,7 MiB         |
| Android 15, emulador Pixel 7 (PSS)  | Cuerpo humano de BodyParts3D, nivel bajo | 185,2 MiB | 207,2 MiB        |
| iOS 26.5, simulador de iPhone (RSS) | FICTICIO de desarrollo                   | 255,1 MiB | 238,3 MiB        |
| iOS 26.5, simulador de iPhone (RSS) | Cuerpo humano de BodyParts3D, nivel bajo | 198,0 MiB | 249,0 MiB        |

Android, de la décima ejecución (la novena difiere menos de un 3 %); iOS, de la novena.
`dumpsys meminfo` y `ps` dan KiB; aquí se pasan a MiB (1 MiB = 1024 KiB). En Android, la columna
de la WebView suma sus procesos aislados; en iOS, la de WebKit suma los procesos de contenido y
de GPU.

## 10. Resultado esperado

Una app Android e iOS que reproduce la experiencia de estudio de la web con la interfaz nativa
y el mismo núcleo 3D, funciona sin conexión con el contenido descargado y no pierde el progreso.

## 11. Posibles errores

- Descargas: sin espacio suficiente (se informa del espacio necesario), integridad (la huella
  SHA-256 no coincide y no se guarda nada), paquete de un formato posterior (hay que actualizar
  la app) y fallo de red (se puede reintentar).
- Sincronización: un evento rechazado por el servidor (versión antigua de la actividad o
  inválido) queda en la lista de rechazados con su motivo. Si la sesión cambia durante un envío,
  el envío se detiene y los eventos siguen en la cola de su usuario: nunca se envían con la
  sesión de otra cuenta.
- Visor: si el sistema cierra el proceso de la WebView, se monta una nueva y se vuelve a cargar
  el modelo. Sin WebGL, se muestra el aviso.
- CI: los ejecutores de macOS pueden no estar disponibles (GitHub canceló un trabajo de iOS sin
  empezar). El emulador puede mostrar avisos de «no responde» del sistema; el script los cierra.

## 12. Cómo verificar que funciona

- En la CI: el flujo «App móvil (Android e iOS)» compila la app de pruebas, levanta el backend
  con los datos FICTICIOS y los modelos reales, y ejecuta los ocho flujos de Maestro en el
  emulador y en el simulador. El resumen del trabajo muestra los flujos y la memoria.
- En local: `pnpm --filter @anatomy-lab/mobile start` con un emulador o un dispositivo
  (`apps/mobile/README.md`), y `pnpm --filter @anatomy-lab/mobile test`.

## 13. Documentación actualizada

ADR 0041 a 0044, MOBILE_SPIKE, API_SPECIFICATION (1.7.0), ARCHITECTURE, 3D_ENGINE, SECURITY,
TESTING, DEPLOYMENT, LOCAL_DEVELOPMENT, `apps/mobile/README.md`, ROADMAP, PROJECT_MASTER,
CHANGELOG y README.

## Ejecuciones de las pruebas nativas

| Ejecución | Android                                      | iOS                                     | Qué se corrigió después                                                                                                                                |
| --------- | -------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 a 3     | Ningún flujo encontraba la interfaz          | No compilaba con la Xcode de `macos-15` | El dispositivo está en inglés: los flujos eligen el español; pestañas por identificador; fallo transitorio de Gradle; ejecutor `macos-26` (Xcode 26.6) |
| 4         | 5 de 8                                       | Compila con Xcode 26.6; 3 de 8          | Toques en el modelo FICTICIO, WebView nueva tras perder su proceso, firma ad hoc (llavero)                                                             |
| 5         | Cancelada por un push posterior              | Cancelada                               | —                                                                                                                                                      |
| 6         | Aviso «no responde» del sistema sobre la app | Sin ejecutor de macOS                   | Se cierran los avisos del sistema                                                                                                                      |
| 7         | 7 de 8                                       | 7 de 8                                  | El paso de la actividad en la dirección; iOS abre el recorrido por enlace profundo                                                                     |
| 8         | 7 de 8 (con trazas)                          | 5 de 8                                  | Bucle de montajes del reproductor; esperar a la app tras abrirla                                                                                       |
| 9         | **8 de 8**                                   | 5 de 8                                  | iOS abre el recorrido sin visitar Aprender; desplazamiento en Descargas                                                                                |
| 10        | **8 de 8**                                   | Sin ejecutor de macOS (dos intentos)    | —                                                                                                                                                      |

## Hallazgos

- **React Three Fiber para navegador no funciona en React Native**: falta `Worker`, que exige el
  decodificador Draco de three.js. El núcleo de la web en una WebView sí funciona, con la
  interfaz nativa, y nada de lo medido justifica Unity (ADR 0041).
- **Expo SDK 58 y Xcode**: `expo-modules-jsi` se compila desde el código en el modo Swift 6 y
  falla con Xcode 26.3 (condición de carrera de datos); compila con Xcode 26.6 (ejecutor
  macos-26).
- **Llavero en el simulador**: una app sin firmar no puede guardar en el llavero de iOS; con
  firma ad hoc sí (sin cuenta de Apple).
- **Bucle de montajes en la actividad guiada** (error real, encontrado por las pruebas nativas y
  no por Jest): cuando la consulta del progreso se recargaba sin datos tras una sincronización,
  la pantalla volvía al indicador de carga. El reproductor se desmontaba y, al montarse, guardaba
  su paso y sincronizaba otra vez. Las pruebas de Jest no lo veían porque renderizaban con un
  cliente de consultas propio (la sincronización invalida el de la app) y respuestas sin retardo.
  Corregido, con una prueba de regresión que reproduce las dos condiciones.
- **Cierres del proceso web del visor en Android**: el emulador los registraba durante el
  recorrido guiado; las trazas los mostraban junto a cada nuevo montaje del reproductor del bucle
  anterior. Además, si el sistema cierra ese proceso, la app monta una WebView nueva (la que lo
  pierde no se puede recargar) y la actividad conserva su paso en la dirección.
- **XCTest y la pestaña Aprender**: en iOS, XCTest no obtuvo el árbol de accesibilidad de esa
  pestaña con sesión; el flujo abre el recorrido por su enlace profundo, que el sistema confirma
  con un aviso «Open».
- **Idioma del dispositivo**: los dispositivos de la CI están en inglés y la app sigue el idioma
  del sistema; los flujos eligen el español en la cuenta.

## Cambios de plan y decisiones

- Visor móvil: WebView con `viewer-core` en lugar de React Three Fiber nativo o Unity (ADR 0041).
- Sesión nativa con el refresh token en el cuerpo y en el llavero (ADR 0042).
- Contenido sin conexión por paquetes de cada modelo y sincronización idempotente (ADR 0043).
- Pruebas nativas en la CI con el emulador de Android, el simulador de iOS y Maestro, en el
  ejecutor macos-26 y con firma ad hoc (ADR 0044).

## Propuestas pendientes de confirmación por el revisor académico

Ninguna nueva: la app muestra el mismo contenido que la web, con las mismas marcas de revisión
pendiente y de datos FICTICIOS.

## Decisiones pendientes del responsable del proyecto

- Cuentas de desarrollador de Apple y de Google, firma de la app, identificador definitivo
  (`com.anatomylab3d.app` es provisional), política de privacidad y fichas de las tiendas, antes
  de publicar la app.
- Teléfonos de referencia para medir la memoria y los FPS en dispositivos reales (también los
  equipos de referencia del ADR 0027).
- Obligaciones de CC BY-SA 4.0 de Z-Anatomy antes de distribuir la app.
- Las pendientes de fases anteriores: persona revisora académica, aprobación de las fichas de
  procedencia, cuenta y dominio de Resend, fuente de las acciones musculares, placenta,
  evaluaciones reales y autores de los casos clínicos.
- Autorizar la Fase 8 (universidades).

## Limitaciones de la verificación

- En iOS faltan por verificar el recorrido guiado, las descargas y el uso sin servidor (ver el
  estado al principio).
- Las pruebas nativas usan un emulador y un simulador con WebGL por software, no teléfonos: valen
  el funcionamiento, la interacción táctil y la memoria relativa, no los FPS.
- La memoria se mide como PSS en Android y como RSS en iOS (el RSS incluye memoria compartida):
  no son comparables entre sí.
- Los artefactos de la CI (capturas e informes JUnit) no se pueden descargar desde este entorno;
  los resultados del informe salen del registro de los trabajos.
- La verificación en Windows 11 de la Fase 1 sigue pendiente del equipo.

## Siguiente paso

Verificar en iOS los tres flujos pendientes en cuanto GitHub asigne un ejecutor de macOS y,
con la fase terminada, revisión por el responsable del proyecto, sus decisiones pendientes y,
si procede, autorización de la Fase 8 (universidades).
