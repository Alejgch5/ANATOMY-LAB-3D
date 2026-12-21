# apps/mobile: aplicación Android e iOS

App de ANATOMY LAB 3D para Android e iOS (Fase 7 del [plan](../../docs/ROADMAP.md)).

- Pestañas: atlas con fichas anatómicas, visor 3D táctil, aprendizaje y evaluaciones, progreso
  académico y cuenta.
- Funciones transversales: descargas sin conexión y sincronización del progreso.

## Stack

| Ámbito             | Elección                                                                                              | Decisión                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Framework          | React Native 0.88 con Expo SDK 58 y expo-router                                                       | [ADR 0041](../../docs/decisions/0041-visor-movil-en-webview-con-viewer-core.md)  |
| Lenguaje           | TypeScript estricto                                                                                   | —                                                                                |
| Datos y estado     | TanStack Query y Zustand, como la web                                                                 | —                                                                                |
| Cliente de API     | `@anatomy-lab/api-client` (el mismo contrato OpenAPI que la web)                                      | [ADR 0006](../../docs/decisions/0006-contrato-openapi-cliente-generado.md)       |
| Dominio compartido | `@anatomy-lab/anatomy-domain`: ficha por tipo, vocabulario del atlas, ayudas de las evaluaciones      | —                                                                                |
| Visor 3D           | El núcleo de la web (`viewer-core`) en una WebView (`packages/viewer-bridge`) con un protocolo tipado | [ADR 0041](../../docs/decisions/0041-visor-movil-en-webview-con-viewer-core.md)  |
| Sesión             | Refresh token en `expo-secure-store` (Keychain y Keystore); access token solo en memoria              | [ADR 0042](../../docs/decisions/0042-sesion-en-la-app-nativa.md)                 |
| Sin conexión       | Paquetes por modelo 3D y cola de progreso idempotente                                                 | [ADR 0043](../../docs/decisions/0043-contenido-sin-conexion-y-sincronizacion.md) |
| Pruebas nativas    | Maestro en el emulador de Android y el simulador de iOS de la CI                                      | [ADR 0044](../../docs/decisions/0044-pruebas-de-la-app-en-android-e-ios.md)      |

## Estructura

```
app/                 pantallas (expo-router): pestañas, ficha, visor, actividad, intento, descargas
src/components/      componentes de interfaz (tokens de docs/DESIGN_SYSTEM.md, objetivos táctiles de 44 pt)
src/features/        atlas, visor, aprendizaje, evaluaciones, progreso, cuenta y descargas
src/offline/         almacenamiento, paquetes, caché de modelos, contenido descargado y cola de progreso
src/services/        configuración, clientes HTTP, sesión, llavero y sincronización
src/stores/          preferencias, sesión, estado de la sincronización
src/i18n/            español e inglés con claves tipadas
e2e/                 flujos de Maestro y scripts de la CI nativa
__mocks__/           dobles de los módulos nativos para Jest
```

## Desarrollo local

Requisitos: el stack de desarrollo en marcha ([docs/setup](../../docs/setup/LOCAL_DEVELOPMENT.md))
y Expo Go o una compilación de desarrollo en el dispositivo o el emulador.

```bash
pnpm --filter @anatomy-lab/mobile start
```

- **Direcciones.** La app toma la del backend de Metro: la API en el puerto 8000 y los modelos
  en el 5173 de la misma máquina.
  - Se pueden fijar con `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_ASSET_URL`.
  - En el emulador de Android, el anfitrión es `10.0.2.2`.
- **Página del visor.** `pnpm viewer:build` la genera en `packages/viewer-bridge/dist`. `start`
  y `export` la generan antes.
- **Compilación nativa.** `expo prebuild` crea las carpetas `android/` e `ios/`, que no se
  versionan.
  - `APP_VARIANT=e2e` añade la variante de pruebas: HTTP hacia el backend de la máquina, solo
    para la CI.
  - `EXPO_PUBLIC_E2E_TRACE=1` al empaquetar añade trazas de diagnóstico en el registro del
    sistema (montajes del visor y de las actividades). La CI lo activa; en las demás
    compilaciones no hacen nada.

## Pruebas

| Orden                                                  | Qué comprueba                                                                                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm --filter @anatomy-lab/mobile test`               | Jest con jest-expo y Testing Library: servicios, almacenamiento sin conexión, cola de progreso, pantallas y visor (con una WebView simulada que habla el protocolo del puente) |
| `pnpm --filter @anatomy-lab/mobile lint` y `typecheck` | ESLint (con las reglas de React) y TypeScript                                                                                                                                  |
| `pnpm --filter @anatomy-lab/mobile export`             | Paquetes Hermes de Android e iOS (también en la CI principal)                                                                                                                  |
| Flujo «App móvil (Android e iOS)» de la CI             | Compilación nativa, flujos táctiles de Maestro, memoria con el visor abierto y uso sin servidor ([ADR 0044](../../docs/decisions/0044-pruebas-de-la-app-en-android-e-ios.md))  |

## Lo que no está en la app

- **Necesitan conexión**: las evaluaciones y los casos clínicos (los corrige el servidor), las
  estadísticas, el registro y la cuenta.
- **Solo en la web**, por ahora:
  - el alcance por sistema o región y los límites de tiempo de la práctica libre;
  - la biblioteca (glosario y bibliografía);
  - las herramientas editoriales.
- **Publicación en las tiendas**: falta lo que debe decidir el responsable.
  - Las cuentas de desarrollador de Apple y Google.
  - La firma.
  - El identificador definitivo: `com.anatomylab3d.app` es provisional.
