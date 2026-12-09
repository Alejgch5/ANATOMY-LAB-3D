# apps/mobile: aplicación Android e iOS

> **Estado: no iniciada.** La aplicación móvil se desarrolla en la **Fase 7** del
> [plan del proyecto](../../docs/ROADMAP.md). Esta carpeta existe en la Fase 1 para fijar
> la estructura del monorepositorio y las decisiones que hay que tomar antes de empezar.

## Stack previsto

| Ámbito         | Elección                                        | Motivo                                                     |
| -------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| Framework      | React Native con Expo (SDK estable del momento) | Documento maestro; un solo código para Android e iOS.      |
| Lenguaje       | TypeScript estricto                             | Mismo nivel de rigor que la web.                           |
| Cliente de API | `@anatomy-lab/api-client`                       | Mismo contrato OpenAPI tipado que la web.                  |
| Estado y datos | Zustand y TanStack Query                        | Mismos patrones que la web.                                |
| Credenciales   | `expo-secure-store` (Keychain y Keystore)       | Requisito de seguridad: almacenamiento seguro en el móvil. |
| Visor 3D       | **Pendiente del spike** (ver abajo)             | No se asume que React Three Fiber funcione bien en móvil.  |

Antes de empezar se extraerán a `packages/` las piezas compartidas con la web (textos e
i18n, validaciones y tokens de diseño), como se propone en
[docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

## Decisión pendiente: sesión en la aplicación nativa

La web guarda el refresh token en una cookie `httpOnly` (ver
[docs/SECURITY.md](../../docs/SECURITY.md)). En una aplicación nativa ese mecanismo no es
el adecuado: el refresh token debe guardarse en `expo-secure-store` y enviarse de forma
explícita. Hará falta una variante de los endpoints de `/api/v1/auth/` para clientes
nativos que devuelva el refresh token en el cuerpo de la respuesta. Se documentará en un
ADR al inicio de la Fase 7, con su análisis de riesgos.

## Spike técnico del visor 3D (inicio de la Fase 7)

El documento maestro pide no dar por hecho que React Three Fiber funcione en móvil y
usar Unity solo con justificación. Antes de escribir el visor móvil se comparan cuatro
opciones con el mismo modelo de referencia:

| Opción                                                             | A favor                                  | En contra                                                                              |
| ------------------------------------------------------------------ | ---------------------------------------- | -------------------------------------------------------------------------------------- |
| React Three Fiber nativo (`@react-three/fiber/native` + `expo-gl`) | Reutiliza el código de escenas de la web | Rendimiento y compatibilidad de `expo-gl` (texturas comprimidas, WebGL2) por verificar |
| `react-native-filament` (motor Filament)                           | Rendimiento nativo, PBR y glTF           | API distinta de Three.js: no se comparte código con la web                             |
| Visor web dentro de un `WebView`                                   | Máxima reutilización del visor web       | Límites de memoria (sobre todo en iOS), puente de mensajes, sin conexión               |
| Unity como biblioteca                                              | Máximo rendimiento y herramientas 3D     | Peso, licencias, dos motores que mantener y compilaciones complejas                    |

**Criterios de evaluación** (medidos en un Android de gama media y en un iPhone):

- Carga de un glTF de referencia con compresión Draco o Meshopt y texturas KTX2.
- 60 fps de objetivo (mínimo aceptable: 30 fps estables) al rotar, hacer zoom y desplazar.
- Selección de estructuras por raycasting, aislamiento, transparencia y capas.
- Memoria máxima, tiempo de arranque y tamaño del paquete instalable.
- Funcionamiento sin conexión con modelos descargados.
- Coste de mantenimiento y reutilización de código con `apps/web`.

El resultado se registrará como ADR en `docs/decisions/` antes de implementar el visor.
