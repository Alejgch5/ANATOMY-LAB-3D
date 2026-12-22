# 0044. Pruebas de la app móvil en Android e iOS

- Estado: Aceptada
- Fecha: 2026-12-21

## Problema

El documento maestro pide para el móvil: «Pruebas en Android. Pruebas en iOS. Pruebas de
memoria. Pruebas de interacción táctil.» Y también: «No comprometerse con servicios pagos
innecesarios durante el desarrollo local».

Las pruebas unitarias de la app (Jest con jest-expo) comprueban la lógica y las pantallas, pero
no el código nativo, la WebView del visor, WebGL ni el tacto real. Hay además tres
condiciones:

- El proyecto no tiene dispositivos físicos. El responsable todavía no ha fijado los dispositivos
  de referencia (decisión pendiente desde la Fase 6).
- El contenedor de desarrollo no tiene KVM (no puede arrancar un emulador) ni macOS.
- El repositorio es público. Por eso GitHub Actions no cobra los minutos de sus ejecutores
  estándar, incluidos los de macOS.

## Alternativas

1. **Maestro en el emulador y el simulador de GitHub Actions** (elegida).
   - Flujos en YAML iguales para Android e iOS: toques, arrastres y texto.
   - Encuentra los elementos por su texto o por el `testID` de React Native.
   - No cambia el código de la app y no necesita cuentas ni servicios de pago.
2. **Detox.** Su sincronización con la app es más profunda, pero exige integrar su biblioteca en
   el proyecto nativo y mantener una configuración por plataforma.
3. **Appium.** Más infraestructura (servidor y controladores) y pruebas más lentas.
4. **Granjas de dispositivos reales** (Firebase Test Lab, BrowserStack, AWS Device Farm).
   Usan dispositivos reales, pero son de pago o exigen cuentas y credenciales. Quedan fuera por
   las dos reglas citadas.
5. **EAS Build** (compilación en la nube de Expo). Exige una cuenta y credenciales del servicio.

## Decisión

### Flujo de trabajo

`.github/workflows/mobile.yml` es un flujo aparte de la CI principal, para no alargarla. Se
ejecuta en las PR que tocan la app, el backend o los paquetes, y en `main`. Tiene dos trabajos:

| Trabajo | Ejecutor               | Dispositivo                                                                           |
| ------- | ---------------------- | ------------------------------------------------------------------------------------- |
| Android | `ubuntu-24.04` con KVM | Emulador API 35 (Google APIs, x86_64), perfil Pixel 7, GPU por software (SwiftShader) |
| iOS     | `macos-26`             | Simulador de iPhone del iOS más reciente instalado, con la Xcode estable más reciente |

### Compilación

- Los proyectos nativos no se versionan: se generan en la CI con `expo prebuild`.
- La CI compila un **release con el JavaScript incluido**, como una publicación (sin Metro):
  - Android: `assembleRelease` solo para x86_64, firmado con la clave de depuración. Sirve
    para probar, no para publicar.
  - iOS: configuración Release para el simulador, con firma ad hoc («Sign to Run Locally»,
    sin equipo ni cuenta de Apple). Sin firma, el llavero del simulador rechaza a la app y no se
    puede guardar la sesión.
  - Expo SDK 58 pide una Xcode reciente: con Xcode 26.3, lo más nuevo de `macos-15`,
    `ExpoModulesJSI` no compila (concurrencia estricta de Swift 6). En `macos-26`, con Xcode 26.6,
    sí compila.
  - Las dependencias de Gradle quedan en caché entre ejecuciones (`gradle/actions/setup-gradle`).
    Si falla la red de sus repositorios, el build se reintenta una vez con un aviso.
- **Variante de pruebas** (`APP_VARIANT=e2e`): en Android permite HTTP hacia el backend de la
  propia máquina. En iOS no hace falta, porque ATS ya permite `localhost`. Las demás
  compilaciones no cambian: Android solo admite HTTPS.

### Backend de las pruebas

- Es el mismo backend, con la configuración de desarrollo, PostgreSQL 17 y Redis 7.
  - En Linux corren como contenedores de servicio.
  - En macOS, que no tiene Docker, salen de Homebrew.
- Datos: el contenido FICTICIO de desarrollo y los modelos reales de BodyParts3D 4.0
  (esqueleto y cuerpo completo).
- Los modelos se sirven desde `apps/web/dev-assets` (script `apps/mobile/e2e/backend.sh`).

### Flujos (`apps/mobile/e2e/flows`)

1. Arranque limpio y las cinco pestañas.
2. Búsqueda en el atlas y ficha con desplazamiento.
3. Visor 3D con el modelo FICTICIO: tocar para seleccionar, aislar, mostrar todo, girar con un
   arrastre y abrir la ficha desde la selección.
4. Visor 3D con el cuerpo humano real (nivel de detalle bajo).
5. Registro de una cuenta FICTICIA y recorrido guiado completo, con la escena de cada paso. En
   Android el recorrido se abre desde la lista de Aprender. En iOS se abre con su enlace
   profundo, que así también se prueba (el sistema lo confirma con un aviso «Open»); la lista de
   Aprender se toca en iOS en el flujo sin servidor.
   - Tras el registro, iOS ofrece guardar la contraseña con la hoja «Save Password?», que tapa
     la app: XCTest solo ve la hoja y la barra de estado. El flujo la cierra con «Not Now». Esta
     hoja explicaba los fallos de iOS que se atribuyeron primero a la pestaña Aprender.
6. Descarga del modelo FICTICIO con su contenido.
7. **Sin servidor**: la CI detiene el backend y comprueba el atlas, el visor y la actividad con
   lo descargado. El avance queda en la cola local.
8. **Reconexión**: el backend vuelve, la sesión se renueva y la cola se sincroniza.

- Cada flujo empieza abriendo la app. Así no depende de la navegación hacia atrás, que es
  distinta en cada plataforma.
- Los flujos están escritos en español. El emulador y el simulador de la CI están en inglés, así
  que el primer flujo elige el idioma en la cuenta; la preferencia se conserva.
- Las pestañas se tocan por su identificador (`tabBarButtonTestID`).
- Maestro va fijado en la versión 2.14.0, sin su analítica.
- Android: el emulador recién arrancado muestra a veces el aviso «Pixel Launcher isn't
  responding» sobre la app. El script desactiva esos avisos (`hide_error_dialogs`) y cierra el
  que aparezca entre flujos; cada flujo también lo cierra tras abrir la app.
- Tras abrir la app, cada flujo espera a que el atlas esté listo antes de tocarla
  (`subflows/app-lista.yaml`): en iOS, un toque en las pestañas durante el arranque se perdió.

### Diagnóstico

Los artefactos de GitHub Actions no se pueden descargar desde el entorno de desarrollo en la
nube. Por eso, al arrancar la app y tras cada flujo que falla, el script escribe en el registro
del trabajo:

- los textos e identificadores en pantalla (en iOS, con la profundidad y el número de elementos
  del árbol, y los mensajes del controlador de XCTest de Maestro);
- los errores de la app (logcat o el registro del simulador);
- las últimas peticiones al backend y las últimas órdenes de Maestro;
- en Android, las trazas de la variante de pruebas (`EXPO_PUBLIC_E2E_TRACE=1`): cuándo se montan
  la raíz, las actividades, el reproductor y el visor. En iOS, una compilación release de React
  Native solo lleva los errores al registro.

### Memoria

Se mide con el visor abierto, tras los flujos 3 y 4 (`apps/mobile/e2e/run-flows.sh`):

- **Android**: PSS (`dumpsys meminfo`) del proceso de la app y suma del PSS de los procesos
  aislados de la WebView (tabla «Total PSS by process»).
- **iOS**: RSS en el anfitrión del proceso de la app y de los procesos de WebKit (contenido y
  GPU) del simulador.
- Solo se anota si el flujo del visor terminó bien; si no, la tabla lo indica.

Los valores salen en el resumen del trabajo. Las capturas, los informes JUnit y los registros
quedan 14 días como artefactos.

## Limitaciones

- **Un emulador o un simulador no es un dispositivo.**
  - El emulador de Android dibuja por software (SwiftShader).
  - El simulador de iOS usa la memoria del Mac sin los límites de un iPhone. Su RSS no es la
    huella que el sistema vigila en un dispositivo.
  - Por eso las cifras sirven para comparar ejecuciones y detectar regresiones, no como límite
    real. Las medidas en dispositivos esperan a que se fijen los dispositivos de referencia.
- Los flujos cubren los recorridos principales, no todas las pantallas. Las pantallas tienen
  además sus pruebas unitarias.
- El toque en el modelo prueba varios puntos hasta seleccionar una estructura, porque el encuadre
  depende del tamaño de la pantalla. Comprueba que el toque llega al visor y selecciona, no una
  estructura concreta.
- El emulador de Android registró cierres del proceso web del visor durante el recorrido
  guiado. Las trazas los mostraban junto a cada montaje del bucle de la actividad, ya corregido.
  Si el sistema cierra ese proceso, la app monta una WebView nueva (la que lo pierde no se puede
  recargar) y la actividad conserva su paso en la dirección.

## Consecuencias

- Cada PR que toca la app se prueba en las dos plataformas sin coste.
  - La compilación nativa añade unos minutos a cada ejecución.
  - El flujo corre en paralelo a la CI principal.
- Publicar en las tiendas sigue fuera del alcance. Necesita las cuentas de desarrollador de
  Apple y Google, la firma y el identificador definitivo de la app (decisiones del responsable).
