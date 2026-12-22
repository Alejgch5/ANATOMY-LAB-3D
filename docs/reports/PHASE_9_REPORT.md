# Informe de la Fase 9: Monetización

> Fecha: 22 de diciembre de 2026. Entregable del documento maestro: **modelo de negocio
> implementado** («Free. Plus. Institution. Suscripciones. Pagos. Permisos premium»). El
> responsable autorizó la fase el 22-12-2026. Estructura según la metodología obligatoria
> (sección 23).
>
> **Estado: terminada en lo técnico, sin cobrar.** Los tres planes, los permisos premium, las
> suscripciones, los pagos y las licencias institucionales funcionan de principio a fin en
> desarrollo con un **proveedor de pagos simulado** (no cobra ni pide datos de pago). Una E2E lo
> recorre: cuenta Free → lección Plus bloqueada → pago simulado → Plus activo → lección
> desbloqueada → cancelación. **No hay precios ni proveedor real**: la sección 13 del documento
> maestro prohíbe fijar precios antes de analizar costes y validar el mercado, y elegir el
> proveedor es una decisión del responsable. El cobro real está desactivado y producción se
> niega a arrancar con el simulado.

## Resumen

| Requisito (documento maestro)                                                                     | Resultado                                                                                                                                                                                                                        | Detalle   |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Free («contenido anatómico fundamental, exploración 3D básica, fichas, búsqueda, cuestionarios…») | **Hecho.** Todo lo fundamental es gratuito en todos los planes: atlas, visor y modelos 3D, fichas, búsqueda, cuestionarios y progreso básico                                                                                     | ADR 0048  |
| Plus («disección avanzada, herramientas avanzadas, contenido complementario, casos ampliados…»)   | **Hecho lo que ya existe**: contenido complementario (actividades Plus), casos clínicos ampliados y estadísticas avanzadas. Disección y herramientas avanzadas, tutor ampliado y descargas ampliadas figuran como «próximamente» | ADR 0048  |
| Institution («panel docente, cursos, grupos, evaluaciones, informes, administración…»)            | **Hecho.** Licencia por institución (fechas, plazas, Plus para los miembros); sin licencia vigente, solo lectura; informe agregado en CSV                                                                                        | ADR 0050  |
| Suscripciones                                                                                     | **Hecho.** Una por persona, cancelación al final del periodo, gracia tras un cobro fallido, caducidad periódica y concesiones manuales                                                                                           | ADR 0049  |
| Pagos («sistema de suscripciones preparado para integrar un proveedor de pagos»)                  | **Hecho con un proveedor simulado.** Proveedor por adaptador, sesiones de pago y webhooks firmados e idempotentes. **Pendiente del responsable**: el proveedor real                                                              | ADR 0049  |
| Permisos premium                                                                                  | **Hecho**, decididos en el backend con una sola fuente (`entitlements.py`); la web y la app solo reflejan lo que reciben                                                                                                         | ADR 0048  |
| «No establecer precios hasta analizar costos operativos y validar el mercado»                     | **Cumplido.** `price` es siempre `null`; la web muestra «Precio por definir»                                                                                                                                                     | —         |
| «No almacenar datos de tarjetas directamente»                                                     | **Cumplido.** El pago se hace en la página del proveedor; solo se guardan sus referencias y los eventos firmados                                                                                                                 | SECURITY  |
| «Respetar las licencias de los modelos y materiales»                                              | **Cumplido en el diseño**, pendiente de revisión legal: Plus no bloquea ningún modelo ni ficha de terceros ni aplica DRM                                                                                                         | LICENSING |
| «No bloquear contenido anatómico fundamental detrás de una suscripción»                           | **Cumplido.** Una actividad Plus muestra igualmente su título, su resumen y sus estructuras clave, cuyas fichas son gratuitas                                                                                                    | ADR 0048  |
| «Implementar autorización en el backend. No depender exclusivamente de ocultar botones»           | **Cumplido.** Sin Plus, el servidor no entrega los pasos ni las preguntas y responde `403 plus_required` al progreso, a los casos y a la sincronización                                                                          | SECURITY  |

## 1. Objetivo

Implementar el modelo de negocio (Free, Plus e Institution) con suscripciones, pagos preparados
para un proveedor externo y permisos premium aplicados en el backend, sin fijar precios, sin datos
de tarjetas, sin servicios de pago durante el desarrollo y sin bloquear el contenido anatómico
fundamental.

## 2. Descripción técnica

- **App `subscriptions` del backend.**
  - `plans.py`: catálogo de planes y funciones en código (6 de Free, 7 de Plus, 7 de
    Institution), con las funciones «próximamente», que no bloquean nada.
  - `entitlements.py`: la única fuente de verdad de «Mi plan». El orden es suscripción en vigor
    o concesión manual, licencia de una institución con `includes_plus`, personal de la
    plataforma (`STAFF`) y, si no hay nada, Free. Se guarda en el objeto del usuario durante la
    petición.
  - Modelos `BillingCustomer`, `Subscription` (una abierta por persona, restricción condicional),
    `CheckoutSession`, `BillingEvent` (único por proveedor e identificador) e
    `InstitutionLicense`.
  - `providers/`: interfaz `PaymentProvider` (crear el pago, cancelar al final del periodo,
    validar un evento) y el proveedor **simulado**, con firma HMAC-SHA256, marca de tiempo y 5
    minutos de tolerancia. Solo se usa en desarrollo y pruebas.
  - `services.py`: empezar el pago, cancelar y deshacer, procesar los webhooks (atómico,
    idempotente, ignora los eventos atrasados) y caducar. Errores con el formato común.
  - Tarea periódica `subscriptions.expire` (cada hora) y administración de Django: concesiones
    manuales editables, suscripciones pagadas solo de lectura y licencias.
- **Permisos premium en las apps existentes.**
  - `learning`: campo `access` (`FREE` o `PLUS`) en la actividad y su instantánea; sin Plus, la
    respuesta lleva `locked: true` y ni pasos, ni preguntas, ni objetivos.
  - `progress`: guardar, completar y reiniciar una actividad Plus responde `403 plus_required`;
    la sincronización sin conexión la rechaza con ese motivo.
  - `assessments`: un caso Plus no se empieza sin Plus; las estadísticas avanzadas (por sistema,
    por región y errores frecuentes) van vacías con `advanced_locked`.
  - `offline`: los paquetes son públicos, así que sus actividades Plus son siempre la muestra.
  - `institutions`: `licensing.py` exige una licencia vigente para crear o avanzar
    (`license_required`) y comprueba las plazas (`seats_exhausted`); la institución y el curso
    dicen si tienen licencia; informe agregado `report.csv`.
- **API 1.9.0**, compatible: `/api/v1/billing/` y los campos nuevos
  ([API_SPECIFICATION](../API_SPECIFICATION.md#planes-suscripciones-y-pagos-fase-9-190)).
- **Web.** `/plans` sin precios, «Mi plan» (`/app/subscription`), la página del pago simulado
  (`/billing/simulated/:id`, con el aviso «[SIMULACIÓN]»), avisos Plus en el catálogo, la
  actividad y las estadísticas, y la licencia con el informe en la administración institucional.
  Las actividades se piden con la sesión cuando ya se sabe quién mira y se guardan por persona.
- **App móvil.** El plan en «Cuenta» y los avisos Plus en las actividades y los casos, **sin
  compras dentro de la app** (las tiendas exigen sus propias compras integradas; es una decisión
  aparte). Las actividades se piden con la sesión.
- **Datos FICTICIOS.** La lección «capas» es del plan Plus y la institución ficticia tiene una
  licencia FICTICIA vigente con Plus.

## 3. Archivos creados

- `apps/backend/apps/subscriptions/`: `plans.py`, `choices.py`, `models.py`, `entitlements.py`,
  `providers/` (`base.py`, `simulated.py`), `services.py`, `tasks.py`, `admin.py`, `api/`,
  `urls.py` y la migración `0001_initial`.
- `apps/backend/apps/institutions/licensing.py`, `apps/learning/access.py` y la migración
  `learning/0005_learning_access`.
- Pruebas del backend: `tests/subscriptions/` (`factories.py`, `test_billing.py`,
  `test_entitlements.py`, `test_premium.py`) y `tests/institutions/test_licenses.py`.
- Web: `features/billing/` (`api.ts`, `paths.ts`, `PlansPage.tsx`, `SubscriptionPage.tsx`,
  `SimulatedCheckoutPage.tsx`, `components/PlusLock.tsx`, `BillingPages.test.tsx`), textos
  `billing.es.ts` y `billing.en.ts` y datos de prueba `test/billing.ts`.
- App: `src/features/account/api.ts` («Mi plan»).
- E2E: `tests/e2e/specs/billing.spec.ts`.
- ADR [0048](../decisions/0048-planes-y-permisos-premium.md),
  [0049](../decisions/0049-suscripciones-y-pagos.md) y
  [0050](../decisions/0050-licencias-institucionales.md) y este informe.

## 4. Archivos modificados

- Backend: ajustes (`base.py`: app, límites, variables `BILLING_*`, tarea, enumeraciones y versión
  del contrato; `development.py`, `test.py` y `production.py`), rutas de la API, `learning`
  (modelo, instantánea, proyección, administración, serializadores y vistas), `progress`
  (vistas, sincronización y motivos), `assessments` (inicio de casos y estadísticas),
  `offline/packs.py`, `institutions` (cursos, membresías, calificaciones, serializadores, vistas
  y rutas), los dos comandos de datos ficticios y las traducciones (`locale/es`).
- Contrato `packages/api-client/openapi/schema.yaml`, tipos generados y alias del cliente.
- Web: rutas, navegación («Planes»), panel, tarjeta y página de la actividad, estadísticas,
  curso, administración institucional, textos y datos de prueba.
- App: pestañas «Aprender» y «Cuenta», pantalla de la actividad, peticiones del aprendizaje,
  textos (también el motivo `plus_required` de la sincronización) y datos de prueba.
- Paquete `anatomy-domain`: datos de prueba de las estadísticas.
- E2E: auditoría de accesibilidad de las páginas nuevas.
- Documentación (sección 13).

## 5. Dependencias

Ninguna nueva, ni en el backend, ni en la web, ni en la app. **Ningún servicio de pago**: el
proveedor simulado no sale del entorno de desarrollo.

## 6. Comandos exactos

```bash
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_fictitious_content
docker compose exec backend python manage.py seed_fictitious_institution   # --password, --reset
docker compose exec backend pytest tests/subscriptions tests/institutions/test_licenses.py
pnpm --filter @anatomy-lab/web test -- src/features/billing
pnpm --filter @anatomy-lab/mobile test
pnpm --filter @anatomy-lab/e2e exec playwright test specs/billing.spec.ts
```

## 7. Código

Documentado en los módulos, en los ADR 0048 a 0050 y en
[API_SPECIFICATION](../API_SPECIFICATION.md#planes-suscripciones-y-pagos-fase-9-190) y
[DATABASE](../DATABASE.md#esquema-de-la-fase-9-planes-suscripciones-y-licencias).

## 8. Funcionamiento

1. Cualquiera consulta `/plans`: Free, Plus e Institution con sus funciones, «Precio por
   definir» y, en desarrollo, el aviso de pagos simulados.
2. Sin Plus, una actividad Plus muestra su título, su resumen, su nivel y sus estructuras clave
   (fichas gratuitas) y un aviso con el enlace a los planes. El servidor no envía sus pasos ni
   sus preguntas.
3. Con sesión, «Hazte Plus» crea una sesión de pago y lleva a la página del proveedor (en
   desarrollo, la del simulado, donde se elige el resultado).
4. El proveedor avisa con un evento firmado; solo entonces se crea o cambia la suscripción. Al
   volver, «Mi plan» confirma Plus y la fecha de renovación.
5. Desde «Mi plan» se cancela al final del periodo pagado (se mantiene Plus hasta entonces) o se
   deshace la cancelación. Si un cobro falla, Plus sigue 7 días de gracia; después, la tarea
   periódica cierra la suscripción.
6. La administración del sistema registra la licencia de cada universidad (fechas, plazas y si
   incluye Plus) y concede Plus a mano cuando hace falta (becas, revisión, pruebas).
7. Sin licencia vigente, la institución queda en solo lectura y la web lo avisa en la
   institución y en sus cursos; la administración ve la licencia y descarga el informe agregado.
8. La app muestra el plan en «Cuenta» y los avisos Plus, sin vender nada.

## 9. Pruebas

| Suite                                  | Resultado al cerrar la fase                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Backend                                | 530 pruebas (50 nuevas), 97,29 % de cobertura (local y CI)                                                             |
| Web                                    | 289 pruebas (18 nuevas), 96,57 % de sentencias y 86,81 % de ramas (local)                                              |
| Núcleo del visor, dominio, puente, API | 105, 15, 24 y 3 pruebas, sin cambios (el dominio, con el campo nuevo en sus datos de prueba)                           |
| App móvil                              | 123 pruebas (5 nuevas)                                                                                                 |
| E2E de la web                          | 55 por navegador (5 nuevas: el recorrido Free → Plus y la auditoría de `/plans` y de la muestra Plus en los dos temas) |

Comprobado también en local con Chromium sobre Docker Compose: `billing.spec.ts`, la auditoría
de accesibilidad (sin infracciones de WCAG A y AA en las páginas nuevas, también «Mi plan» y el
pago simulado con sesión) y las E2E del aprendizaje, la cuenta, las evaluaciones y la
plataforma universitaria (40 de 40 y 3 de 3).

## 10. Resultado esperado

En desarrollo, una cuenta nueva es Free; al simular un pago correcto pasa a Plus y la lección
Plus se abre entera; al cancelar, sigue con Plus hasta el final del periodo. Los miembros de la
institución ficticia tienen Plus por su licencia. En producción no se puede cobrar hasta
integrar un proveedor real.

## 11. Posibles errores

| Síntoma                                                         | Causa y solución                                                                                                                        |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| «Los pagos aún no están disponibles» en `/plans`                | `BILLING_ENABLED` desactivado o sin `BILLING_PROVIDER` (en desarrollo, `simulated`)                                                     |
| `503 billing_unavailable` al empezar el pago                    | Lo mismo, desde la API                                                                                                                  |
| `409 already_subscribed`                                        | La persona ya tiene una suscripción abierta: se gestiona en «Mi plan»                                                                   |
| La actividad Plus sigue bloqueada con Plus                      | La petición salió sin la sesión. La web y la app ya esperan a conocer la sesión; si se reproduce, revisar que el cliente envíe el token |
| `403 license_required` en un curso                              | La institución no tiene una licencia vigente: la registra la administración del sistema                                                 |
| `409 seats_exhausted`                                           | No quedan plazas de ese rol en la licencia                                                                                              |
| Producción no arranca con «El proveedor de pago simulado…»      | `BILLING_PROVIDER=simulated` está prohibido en producción                                                                               |
| Producción no arranca con «BILLING_ENABLED exige un proveedor…» | El cobro solo se activa con un proveedor real integrado (decisión pendiente)                                                            |
| `400 invalid_event` en un webhook                               | Firma ausente o no válida, evento de más de 5 minutos o cuerpo mal formado                                                              |

## 12. Cómo verificar que funciona

1. Con el stack levantado y los datos ficticios, abrir `/learning/lessons/ficticio-leccion-capas`
   sin sesión: se ve la muestra con el aviso Plus.
2. Registrarse, ir a «Planes», pulsar «Hazte Plus» y «Simular un pago correcto»: «Mi plan» dice
   Plus y la lección se abre entera.
3. En «Mi plan», cancelar (Plus hasta el final del periodo) y mantener.
4. Iniciar sesión como `admin.universidad@example.com`: la institución muestra su licencia y
   descarga el informe CSV.
5. Ejecutar las pruebas de la sección 6.

## 13. Documentación actualizada

API_SPECIFICATION (1.9.0), DATABASE, ARCHITECTURE, SECURITY, LICENSING, TESTING,
LOCAL_DEVELOPMENT, ROADMAP, PROJECT_MASTER, CHANGELOG, README, los ADR 0048 a 0050 (con su índice)
y este informe.

## Ejecuciones de la CI

| Commit    | Ejecución   | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `a677bc7` | 50995774435 | Backend en verde (528 pruebas, 97,29 %). El frontend falló en una prueba nueva mal sincronizada (el pago cancelado: comprobaba el aviso antes de que se pintara la página de los planes; corregida en el commit siguiente) y las E2E no llegaron a empezar                                                                                                                                                                                                                                                                                                                                                         |
| `bd2e157` | 50997248843 | **Todo en verde**: backend (530 pruebas, 97,30 %), frontend (web 289 pruebas, 96,57 % de sentencias y 86,89 % de ramas) y E2E en Chromium, Firefox y WebKit (55 de 55 en cada uno)                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `bd2e157` | 50997248831 | App móvil: Android, 6 de 8 flujos. Fallaron «Arranque y pestañas» y «Registro y actividad guiada»: la lista de Aprender decía «sin conexión» porque el cliente con sesión fallaba en el dispositivo (corregido en `a792245`). iOS, cancelado por el envío siguiente                                                                                                                                                                                                                                                                                                                                                |
| `a792245` | 51006274128 | **Todo en verde**: backend (530 pruebas, 97,30 %), frontend (web 289 pruebas, 96,57 % y 86,85 %) y E2E en los tres navegadores (55 de 55 en cada uno)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `a792245` | 51006273939 | App móvil: **Android, 8 de 8 flujos** (memoria con el visor: app 135 MB y WebView 75 MB con el modelo ficticio; app 190 MB y WebView 213 MB con el cuerpo humano). iOS, **6 de 8**: fallaron «Sin conexión con el servidor» y «Reconexión y sincronización». El flujo tocaba el recorrido, la última fila de Aprender, y en el simulador su centro caía bajo la barra de pestañas (la marca Plus nueva alarga una fila de la lista): el toque iba a la pestaña. La segunda depende del progreso de la primera. El flujo ahora desplaza la fila al centro antes de tocarla (corregido en el commit de este informe) |
| `373cdd1` | 51016594152 | **Todo en verde**: backend (530 pruebas, 97,30 %), frontend (web 289 pruebas, 96,57 % de sentencias y 86,89 % de ramas) y E2E en Chromium, Firefox y WebKit (55 de 55 en cada uno)                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `373cdd1` | 51016594331 | App móvil: **Android, 8 de 8 flujos** (PSS con el visor: app 134 MB y WebView 75 MB con el modelo ficticio; app 190 MB y WebView 213 MB con el cuerpo humano) e **iOS, 8 de 8** (primera ejecución completa de iOS desde la Fase 7; memoria: app 316 MB y WebKit 304 MB con el modelo ficticio; app 286 MB y WebKit 509 MB con el cuerpo humano)                                                                                                                                                                                                                                                                   |

## Hallazgos

Corregidos durante la fase:

- **Actividades Plus bloqueadas con Plus** (lo detectó la E2E). Al recargar la página, la web
  pedía la actividad antes de recuperar la sesión, sin token. El servidor devolvía la muestra y
  se quedaba en la caché aunque la persona tuviera Plus. En la app era peor: pedía siempre las
  actividades sin la sesión. Ahora las dos esperan a saber quién mira, envían el token y guardan
  las respuestas por persona. Pruebas nuevas en la web y en la app.
- **Redirección al pago.** La web solo sigue direcciones http(s) del proveedor; el pago simulado
  va siempre a su página interna. Una dirección no válida no se abre.
- **Producción.** Se añadieron pruebas de que producción no arranca con el proveedor simulado ni
  con el cobro activado sin un proveedor real.
- **Estadísticas.** Una prueba existente esperaba las estadísticas avanzadas para un usuario
  Free; ahora comprueba el bloqueo y, con Plus, los datos.

- **La app no podía usar el cliente con sesión en el dispositivo** (lo detectaron los flujos de
  Android al pedir las actividades con la sesión). Con Expo SDK 58, que la app usa desde la Fase
  7, el `fetch` global es el nativo de `expo/fetch`, cuyas respuestas no son instancias del
  `Response` global, y openapi-fetch rechaza el middleware `onResponse` que devolvía la respuesta
  (aunque no la cambiara). Así, **todas las peticiones del cliente con sesión fallaban en el
  dispositivo como si no hubiera conexión**: el progreso del servidor, los intentos de
  evaluación, «Mi plan» y, desde esta fase, las actividades. Ningún flujo de Maestro dependía de
  ellas (la sincronización usa otro cliente) y las pruebas de Jest simulan `fetch` con respuestas
  `Response` de verdad. Ahora el token y la renovación tras un 401 van en el `fetch` del cliente,
  que no pasa por esa comprobación, y una prueba nueva usa respuestas como las de `expo/fetch`
  (falla con el código anterior).
- **Revisión del código de los pagos** (después del primer envío):
  - quien volvía a pagar justo al terminar su periodo, antes de que la tarea horaria cerrara la
    suscripción, chocaba con la regla de una sola suscripción abierta y se quedaba sin Plus tras
    pagar. Ahora el pago completado cierra antes las suscripciones que ya no dan acceso;
  - dos entregas simultáneas del mismo evento daban un error 500 en la segunda. Ahora el evento
    se registra primero y la segunda espera y se trata como repetida;
  - un evento que reabriera una segunda suscripción se registra sin aplicarse, en vez de fallar;
  - dos altas simultáneas podían superar en una las plazas de la licencia. Ahora se hacen de una
    en una (bloqueo de la licencia).
- **Flujos de Maestro frágiles en iOS** (los detectó la CI en `a792245`). Tocaban el recorrido,
  la última fila de Aprender, por su texto; en el simulador de iOS el centro de la fila caía bajo
  la barra de pestañas porque la marca Plus alarga otra fila, y el toque iba a la pestaña. Ahora
  desplazan la fila al centro y la tocan por su identificador. La app no cambia.
- **Prueba mal sincronizada** (la detectó la CI). La prueba del pago cancelado volvía a la página
  del pago antes de que se pintara la de los planes y podía leer el aviso de la página anterior.
  Ahora espera a la página de los planes. También se precisó la prueba de la marca Plus en el
  catálogo, que podía darse por buena con la página anterior.

Observado:

- **Imágenes de Docker en local.** Este entorno no pudo reconstruir la imagen de la web (Corepack
  no llega al registro de npm desde la construcción). Las E2E locales usaron las imágenes de la
  Fase 8, válidas porque la fase no añade dependencias. La CI construye las imágenes de cero.

## Cambios de plan y decisiones

- **Lo «próximamente» no bloquea nada**: disección y herramientas avanzadas, tutor ampliado y
  descargas ampliadas no existen todavía, así que no se cobra por ellas (ADR 0048).
- **Personal de la plataforma con Plus** (`STAFF`): edición y revisión necesitan ver el contenido
  Plus completo (ADR 0048).
- **Paquetes sin conexión con muestras.** Son públicos y se comparten entre personas, así que
  llevan las muestras de las actividades Plus. Las descargas ampliadas de Plus quedan para cuando
  existan.
- **Sin compras dentro de la app** (ADR 0049): las tiendas exigen sus compras integradas, que
  necesitan cuentas de desarrollador y una decisión aparte. La app muestra el plan.
- **El curso dice si tiene licencia** (`licensed`), para que la web avise del modo de solo
  lectura sin pedir la institución.

## Propuestas pendientes de confirmación por el revisor académico

Ninguna: la fase no añade contenido anatómico. La lección Plus es FICTICIA de desarrollo.

## Decisiones pendientes del responsable del proyecto

- **Antes de cobrar:**
  - el proveedor de pagos (su adaptador, la firma de sus webhooks y su secreto como secreto del
    despliegue);
  - los precios, tras analizar los costes operativos y validar el mercado (sección 13);
  - impuestos y facturación, y la jurisdicción;
  - condiciones del servicio, cancelación y reembolsos;
  - la **revisión legal del plan Plus frente a las licencias SA** (Z-Anatomy, CC BY-SA 4.0,
    incorporado para un uso académico sin distribución comercial);
  - la política de compras en las tiendas de aplicaciones (compras integradas de Apple y Google).
- Qué contenido real será Plus (hoy solo la lección FICTICIA de desarrollo).
- Cómo se contrata Institution con una universidad real (hoy, la administración del sistema
  registra la licencia en la administración de Django).
- Las pendientes de fases anteriores: política de datos de estudiantes, persona revisora
  académica, cuenta y dominio de Resend, obligaciones de CC BY-SA 4.0 de Z-Anatomy, cuentas de
  Apple y Google y dispositivos de referencia, entre otras.
- Autorizar la Fase 10 (producción).

## Limitaciones de la verificación

- No hay un proveedor de pagos real: el flujo se prueba con el simulado, que firma y procesa los
  eventos como un webhook real.
- Firefox y WebKit solo se prueban en la CI: este entorno solo tiene Chromium.
- Los flujos de Maestro de la app solo se ejecutan en la CI.
- La verificación en Windows 11 de la Fase 1 sigue pendiente del equipo.

## Siguiente paso

Revisión de la fase por el responsable del proyecto, sus decisiones pendientes (sobre todo el
proveedor, los precios y la revisión legal antes de cobrar) y, si procede, autorización de la
Fase 10 (producción).

## Estado de la CI

- **Resultado final, commit `373cdd1`** (anotado en la Fase 10): CI principal en verde (backend,
  frontend y E2E en los tres navegadores) y app móvil en verde en las dos plataformas: Android
  8 de 8 e iOS 8 de 8.
- Historial: en `a792245` iOS pasó 6 de 8 por un toque del flujo bajo la barra de pestañas;
  `373cdd1` (el commit de este informe) lo corrigió con `scrollUntilVisible` y el toque por
  identificador.
