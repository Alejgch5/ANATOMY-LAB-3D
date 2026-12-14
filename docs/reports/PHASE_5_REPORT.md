# Informe de la Fase 5: Aprendizaje

> Fecha: 13 de diciembre de 2026. Entregable del documento maestro: **plataforma académica
> funcional** (biblioteca, lecciones, disección, recorridos y progreso), más la verificación del
> correo y el restablecimiento de la contraseña que el responsable aprobó para esta fase.
> Estructura según la metodología obligatoria (sección 23). Las cifras proceden de la última
> ejecución completa en el entorno de desarrollo (Linux).

## Resumen

| Elemento (sección 22) | Resultado                                                                                                                                    | Verificación                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Biblioteca            | `/library`: glosario con índice alfabético y búsqueda en los tres idiomas, imágenes con licencia y bibliografía citada con dónde se cita     | Pruebas de backend y de páginas, E2E                        |
| Lecciones             | Objetivos, secciones con texto, imagen y escena del visor; legibles sin 3D y con guía paso a paso en el visor                                | Pruebas de backend, de páginas y de la guía                 |
| Disección             | Disección guiada: lo que se retira (acumulado de un paso al siguiente) y lo que hay que identificar, sobre la disección virtual de la Fase 3 | Pruebas de backend, del núcleo y E2E con WebGL              |
| Recorridos            | Paradas sobre una estructura, que el visor selecciona y encuadra                                                                             | Pruebas de backend, de la guía y E2E                        |
| Progreso              | Por actividad (paso guardado, finalizaciones), estructuras vistas y estudiadas, recomendaciones explicables y «Mi progreso»                  | Pruebas de backend y de páginas, E2E                        |
| Cuenta (aprobado)     | Verificación del correo y restablecimiento de la contraseña con correos asíncronos, sin enumeración de cuentas, y pantalla de configuración  | Pruebas de backend y de páginas, E2E con los correos reales |

**Todo el contenido didáctico es FICTICIO** (dos lecciones, un recorrido y una disección
guiada, más un esquema PNG generado por el proyecto) y la interfaz lo marca así. La disección
ficticia **no es un protocolo de disección**. Ningún contenido generado con IA se presenta como
validado: la estructura didáctica y los niveles del progreso son propuestas pendientes del
revisor ([registro](../anatomy/ACADEMIC_REVIEW.md), RA-12 a RA-16).

Además, la fase incorpora la **auditoría automática de accesibilidad** con axe (WCAG 2.1 A y AA) en las E2E, que encontró problemas de nombres accesibles, contraste y enlaces en seis elementos de la interfaz, ya corregidos, y corrige un **fallo de seguridad** anterior en los límites de peticiones (ver «Hallazgos»).

## 1. Objetivo

Convertir el atlas y el visor en una plataforma de estudio: actividades guiadas que enlazan el
texto con el modelo 3D, una biblioteca de consulta y un seguimiento del estudiante, con el mismo
rigor editorial que el contenido anatómico (revisión humana, versiones y nada sin publicar a la
vista), y cerrar la autenticación con la verificación del correo y el restablecimiento de la
contraseña.

## 2. Descripción técnica

- **Contenido de aprendizaje** ([ADR 0029](../decisions/0029-contenido-de-aprendizaje-y-su-publicacion.md)):
  - nueva aplicación `apps/learning` con herencia multitabla (`learning_items` común y
    lecciones, recorridos y disecciones con sus pasos), estructuras clave y citas;
  - se registra en el motor editorial común (cuatro ojos, versiones en `content_versions`) y
    se publica en `published_learning_items`, que es lo único que lee la API pública
    (`/learning/`);
  - los requisitos para enviar a revisión comprueban la coherencia con el contenido publicado;
    el criterio anatómico y el orden de una disección los aporta la revisión humana.
- **Escenas** ([ADR 0030](../decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md)):
  - JSON declarativo por paso, validado en el backend al guardar y al enviar a revisión;
  - la publicación calcula la escena efectiva (paradas seleccionadas, retiradas acumuladas);
  - el núcleo del visor la vuelve a sanear (`sanitizeScene`) y la aplica partiendo del estado
    inicial del modelo (`AnatomyViewer.applyScene`).
- **Guía en el visor:** pestaña «Guía» con el estado en el espacio de trabajo del visor
  (`useGuide`). `?leccion=`, `?recorrido=` o `?diseccion=` y `?paso=` en la dirección; anuncio
  de cada paso con `aria-live` y guardado del paso con sesión.
- **Progreso** ([ADR 0031](../decisions/0031-progreso-del-estudiante-y-privacidad.md)):
  - nueva aplicación `apps/progress` con `learning_progress` y `structure_mastery` («vista» y
    «estudiada»; «dominada» queda para la Fase 6);
  - recomendaciones con su motivo (misma región, estructuras estudiadas, nuevas);
  - sin acceso desde la administración ni analítica de terceros.
- **Biblioteca:**
  - `published_terms` (glosario) y `published_citations` (bibliografía citada), proyecciones
    que mantiene la publicación;
  - las imágenes son activos `IMAGE` con texto alternativo y pie, que nunca llegan al visor 3D.
- **Correos de la cuenta** ([ADR 0028](../decisions/0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md)):
  - tokens firmados de Django y envío asíncrono con Celery (el token se genera en la tarea);
  - backend de archivos en desarrollo, de memoria en pruebas y SMTP en producción;
  - la web quita el código de un solo uso de la dirección al leerlo.
- **Web:** `/learning`, `/learning/:tipo/:slug`, `/library`, `/app/progress`, `/settings`,
  `/forgot-password`, `/reset-password` y `/verify-email`; «Aprende más» en la ficha de cada
  estructura; plurales con `Intl.PluralRules`.
- **Datos ficticios:** `seed_fictitious_content` crea además la imagen y las cuatro actividades.
  El esquema PNG se genera con aritmética exacta en `tools/asset-pipeline`.

## 3. Archivos creados

| Ámbito           | Archivos                                                                                                                                                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aprendizaje      | `apps/backend/apps/learning/`: `models.py`, `choices.py`, `scenes.py`, `validation.py`, `snapshots.py`, `projection.py`, `editorial.py`, `admin.py`, `api/{serializers,filters,views}.py`, `urls.py` y la migración `0001`                                                                                            |
| Progreso         | `apps/backend/apps/progress/`: `models.py`, `services.py`, `api/{serializers,views}.py`, `urls.py` y la migración `0001`                                                                                                                                                                                              |
| Biblioteca       | `apps/backend/apps/anatomy/api/glossary.py` y la migración `0004`; `apps/backend/apps/references/{api,usage,snapshot_sources,urls}.py` y la migración `0002`                                                                                                                                                          |
| Cuenta           | `apps/backend/apps/accounts/{verification,emails,tasks}.py`, plantillas en `templates/accounts/email/` y la migración `0003`                                                                                                                                                                                          |
| Núcleo del visor | `packages/viewer-core/src/scene.ts` y `test/scenes.test.ts`                                                                                                                                                                                                                                                           |
| Web              | `apps/web/src/features/learning/` (catálogo, actividad, progreso, componentes), `features/library/`, `features/settings/`, `features/viewer/guide/`, páginas de la cuenta en `features/authentication/` y textos `i18n/messages/learning.{es,en}.ts`                                                                  |
| Activos          | `tools/asset-pipeline/src/fictitiousImage.ts` y su prueba; `apps/web/dev-assets/ficticio/brazo/v1/esquema-anterior.png`                                                                                                                                                                                               |
| Pruebas          | `apps/backend/tests/{accounts/test_email_flows,learning/test_learning,learning/test_library,progress/test_progress}.py`; `apps/web/src/test/learning.ts` y las pruebas de cada página; `tests/e2e/specs/{learning,accessibility}.spec.ts` y `tests/e2e/support/mail.ts`                                               |
| Documentación    | ADR [0028](../decisions/0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md), [0029](../decisions/0029-contenido-de-aprendizaje-y-su-publicacion.md), [0030](../decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md), [0031](../decisions/0031-progreso-del-estudiante-y-privacidad.md) y este informe |

## 4. Archivos modificados

| Ámbito    | Archivos                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend   | `accounts` (usuario con `email_verified_at`, servicios, vistas, rutas y administración), `anatomy` (versiones de las actividades, glosario, comando de datos ficticios), `assets` (texto alternativo y pie, filtros por tipo y estructura, solo modelos 3D en el visor), ajustes (correo, `WEB_APP_URL`, `DJANGO_NUM_PROXIES` obligatorio en producción, límite de cuenta en desarrollo, 0.5.0 y contrato 1.4.0), traducciones y sus pruebas |
| Contrato  | `packages/api-client/openapi/schema.yaml`, `src/generated/schema.ts`, `src/index.ts` (tipos del aprendizaje, el progreso y la biblioteca)                                                                                                                                                                                                                                                                                                    |
| Núcleo    | `packages/viewer-core/src/AnatomyViewer.ts` (`applyScene`) e `index.ts`                                                                                                                                                                                                                                                                                                                                                                      |
| Web       | rutas, cabecera (navegación, configuración, nombres accesibles), panel, visor (pestaña «Guía»), ficha del atlas («Aprende más»), inicio de sesión, i18n (plurales), tokens de color y prueba de contraste                                                                                                                                                                                                                                    |
| E2E       | `specs/account.spec.ts` (correos), `landing-and-status.spec.ts` (0.5.0 e idioma); dependencia `@axe-core/playwright`                                                                                                                                                                                                                                                                                                                         |
| Versiones | `package.json` de la raíz y de los paquetes (0.5.0)                                                                                                                                                                                                                                                                                                                                                                                          |

## 5. Dependencias

- **Nueva, solo de pruebas:** `@axe-core/playwright` 4.14.1 (y `axe-core`), MPL-2.0, en
  `tests/e2e`. No se distribuye; la licencia ya estaba admitida para herramientas
  ([LICENSING](../LICENSING.md#dependencias-de-software)).
- **Sin dependencias nuevas** en el backend ni en la web: el correo, los tokens, las tareas y
  los plurales usan Django, Celery e `Intl`. La web de producción sigue con los mismos 69
  paquetes y licencias.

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

Aprendizaje: <http://localhost:5173/learning>. Biblioteca: <http://localhost:5173/library>.
Correos de desarrollo: `apps/backend/tmp/emails/`.

## 7. Código

| Pieza                          | Archivo                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| Modelo de las actividades      | `apps/backend/apps/learning/models.py`                                               |
| Escenas y validación           | `apps/backend/apps/learning/scenes.py`, `validation.py`                              |
| Escena efectiva e instantáneas | `apps/backend/apps/learning/snapshots.py`                                            |
| Progreso y recomendaciones     | `apps/backend/apps/progress/services.py`                                             |
| Tokens y correos de la cuenta  | `apps/backend/apps/accounts/verification.py`, `services.py`, `tasks.py`              |
| Glosario y bibliografía citada | `apps/backend/apps/anatomy/api/glossary.py`, `apps/backend/apps/references/usage.py` |
| Escenas en el núcleo           | `packages/viewer-core/src/scene.ts`, `AnatomyViewer.applyScene`                      |
| Guía en el visor               | `apps/web/src/features/viewer/guide/useGuide.ts`, `GuidePanel.tsx`                   |
| Páginas de aprendizaje         | `apps/web/src/features/learning/*Page.tsx`, `features/library/LibraryPage.tsx`       |
| Plurales                       | `apps/web/src/i18n/index.ts` (`translate`, `PluralText`)                             |
| Datos ficticios                | `apps/backend/apps/anatomy/management/commands/seed_fictitious_content.py`           |

## 8. Funcionamiento

1. Un editor crea una lección, un recorrido o una disección en la administración, con sus
   pasos y escenas. Al enviarla a revisión se valida; otro editor la verifica y se publica.
2. El catálogo (`/learning`) lista las actividades publicadas; cada una se lee entera sin 3D.
3. «Empezar en el visor 3D» abre la guía: cada paso aplica su escena al modelo y se refleja en
   la dirección. Con sesión, el paso se guarda; al completar la actividad, sus estructuras
   clave pasan a «estudiadas».
4. «Mi progreso» resume lo hecho, permite continuar donde se dejó y recomienda actividades con
   su motivo. La ficha de cada estructura enlaza las actividades e imágenes que la tratan.
5. La biblioteca reúne el glosario, las imágenes y las fuentes citadas.
6. Al registrarse se envía el enlace de verificación; «¿Has olvidado la contraseña?» envía otro
   para elegir una nueva, que cierra todas las sesiones.

## 9. Pruebas

| Suite                 | Pruebas | Resultado                                                                            |
| --------------------- | ------- | ------------------------------------------------------------------------------------ |
| Backend               | 230     | Todas pasan; 97,84 % de cobertura                                                    |
| Núcleo del visor      | 102     | Todas pasan; 99,72 % sentencias, 94,02 % ramas                                       |
| Web                   | 221     | Todas pasan; 97,15 % sentencias, 87,76 % ramas                                       |
| Herramientas 3D       | 11      | Todas pasan con Node 24 (`.nvmrc`); con otra versión se omiten las 2 de regeneración |
| Cliente de la API     | 3       | Todas pasan                                                                          |
| E2E (stack de Docker) | 40      | Todas pasan, dos veces seguidas: 11 funcionales y 29 de accesibilidad                |

Otras comprobaciones ejecutadas:

- Ruff (lint y formato), `manage.py check`, migraciones al día y esquema OpenAPI sin cambios
  pendientes;
- `pnpm verify` (formato, lint, tipos, pruebas y build);
- un comprobador de enlaces y anclas de la documentación.

Tamaños del build: paquete principal 525 kB (157 kB con gzip; 469 kB en la Fase 4, la
diferencia son las páginas de aprendizaje, biblioteca, progreso, cuenta y configuración) y
fragmento del visor 1,20 MB (329 kB con gzip), que solo se descarga al abrirlo.

## 10. Resultado esperado

- <http://localhost:5173/learning> muestra dos lecciones, un recorrido y una disección, todas
  con la marca FICTICIO.
- La disección se lee sin el visor (pasos, lo que se retira y se identifica, bibliografía). En
  el visor, el primer paso retira la piel y cada «Siguiente» cambia la escena y la dirección.
- Con sesión, «Mi progreso» muestra la actividad en curso con «Continuar», las estructuras
  vistas y estudiadas y las recomendaciones con su motivo.
- La biblioteca muestra el glosario (por ejemplo, 5 términos con la «m»), el esquema con su
  licencia y el manual ficticio, citado por 12 estructuras, 20 relaciones y 4 actividades.
- Al registrarse aparece el aviso de verificación, y el correo llega a `apps/backend/tmp/emails/`.

## 11. Posibles errores

| Síntoma                                                     | Causa                                                                                              | Solución                                                       |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| El catálogo de aprendizaje está vacío                       | Datos ficticios anteriores a la Fase 5                                                             | `seed_fictitious_content --reset`                              |
| No llega ningún correo a `apps/backend/tmp/emails/`         | El worker de Celery no está en marcha, o es el segundo correo del mismo tipo en menos de un minuto | `docker compose logs -f worker`; esperar un minuto             |
| «El enlace no es válido o ha caducado»                      | Enlace usado, caducado (1 hora el de la contraseña) o de otra dirección de correo                  | Pedir uno nuevo                                                |
| Producción no arranca: «DJANGO_NUM_PROXIES debe definirse…» | Falta el número de proxies de confianza                                                            | Definirlo (0 si no hay proxy) ([DEPLOYMENT](../DEPLOYMENT.md)) |
| «Esta actividad usa otro modelo 3D»                         | La guía se abrió en un modelo distinto del de la actividad                                         | «Abrir su modelo»                                              |

## 12. Cómo verificar que funciona

1. `docker compose up --build -d --wait` y
   `docker compose exec backend python manage.py seed_fictitious_content --reset`.
2. Abre <http://localhost:5173/learning>, entra en la disección y pulsa «Empezar en el visor 3D».
3. Crea una cuenta, sigue el enlace de verificación del último archivo de
   `apps/backend/tmp/emails/`, completa una actividad y abre «Mi progreso».
4. Ejecuta las pruebas de la sección 6 (`pnpm e2e` incluye todo lo anterior y la auditoría de
   accesibilidad).

## 13. Documentación actualizada

- **Nueva:** ADR [0028-0031](../decisions/README.md) y este informe.
- **Actualizada:**
  - [API_SPECIFICATION](../API_SPECIFICATION.md) (contrato 1.4.0), [DATABASE](../DATABASE.md),
    [ARCHITECTURE](../ARCHITECTURE.md), [ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md) y
    [3D_ENGINE](../3D_ENGINE.md);
  - [SECURITY](../SECURITY.md), [DEPLOYMENT](../DEPLOYMENT.md), [TESTING](../TESTING.md),
    [DESIGN_SYSTEM](../DESIGN_SYSTEM.md), [LICENSING](../LICENSING.md) y el
    [registro de procedencia](../licensing/PROVENANCE_REGISTER.md);
  - [guía editorial](../anatomy/EDITORIAL_GUIDE.md), [registro de revisión académica](../anatomy/ACADEMIC_REVIEW.md)
    y [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md);
  - [ROADMAP](../ROADMAP.md), [PROJECT_MASTER](../PROJECT_MASTER.md),
    [CHANGELOG](../CHANGELOG.md), el ADR 0007 (plurales) y el README.

## Hallazgos corregidos durante la fase

| Hallazgo                                                                                                                                                                                                                                                                                     | Corrección                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Seguridad, error previo (Fase 1):** sin `DJANGO_NUM_PROXIES`, DRF tomaba la IP del cliente de `X-Forwarded-For` tal como llegaba: cambiando la cabecera en cada intento se esquivaba el límite de inicios de sesión. Apareció al estudiar por qué las E2E repetidas chocaban con el límite | Producción no arranca sin un valor explícito; una prueba comprueba que una cabecera inventada no evita el límite con 0 o 1 proxies |
| **Accesibilidad, errores previos (Fases 1 y 4), encontrados por axe:** el logotipo («Inicio») y los botones de idioma («Español» frente a «ES») tenían un nombre accesible sin su texto visible (WCAG 2.5.3)                                                                                 | Nombres que empiezan por el texto visible; cada idioma se nombra en su propio idioma                                               |
| **Contraste en el tema claro:** axe encontró la marca FICTICIO a 4,08:1 y las tarjetas del atlas sin contenido a 4:1 (por la opacidad); la prueba de contraste ampliada, las insignias de marca a 4,41:1                                                                                     | `warning` a `#92400e`, insignias con `brand-strong`, sin opacidad; la prueba de contraste cubre cada tono con su tinte real        |
| Enlaces dentro de un texto distinguidos solo por el color (axe, WCAG 1.4.1)                                                                                                                                                                                                                  | Subrayados                                                                                                                         |
| Las etiquetas de los filtros envolvían el control y su nombre accesible incluía la opción elegida («Tipo Todos los tipos»; lo detectó una E2E)                                                                                                                                               | Etiquetas junto al control, no alrededor                                                                                           |
| Las pestañas de la biblioteca no respondían a las flechas (revisión del código)                                                                                                                                                                                                              | Patrón de teclado de WAI-ARIA, con prueba                                                                                          |
| «1 pasos», «Estudiada 1 veces» y «Estudiada · Estudiada 1 vez»                                                                                                                                                                                                                               | Plurales con `Intl.PluralRules` y texto sin repetición                                                                             |
| Los códigos de un solo uso se quedaban en la dirección (historial y cabecera `Referer`)                                                                                                                                                                                                      | La página los guarda en memoria y los quita de la dirección                                                                        |
| La guía podía empezar antes de saber si había sesión (y no guardar el primer paso), y al iniciar sesión desde ella se perdía el paso                                                                                                                                                         | Espera a conocer la sesión, guarda cada paso por separado y vuelve a la misma dirección tras iniciar sesión                        |
| Las imágenes llegaban a la lista de modelos del visor y al manifiesto (lo reveló la prueba de los datos ficticios)                                                                                                                                                                           | El visor solo recibe activos `MODEL_3D`                                                                                            |
| La verificación del correo repetía el enlace «Ir a mi panel», y el aviso de restablecimiento de la API trataba de usted                                                                                                                                                                      | Un solo enlace; la API tutea, como la web                                                                                          |
| Dos ejecuciones seguidas de las E2E superaban el límite de peticiones de cuenta (10 por minuto)                                                                                                                                                                                              | 30 por minuto en desarrollo; producción sigue en 10                                                                                |
| Una prueba de las herramientas de activos no cumplía el formato de Prettier (`pnpm verify` y la CI fallarían)                                                                                                                                                                                | Formateada                                                                                                                         |

## Cambios de plan y decisiones

- **Cursos en la Fase 8:** el documento maestro situaba `GET /learning/courses/` en la Fase 5,
  pero los cursos son institucionales (docentes, grupos, matrículas) y agrupan actividades que
  ya existen. Pasan a la Fase 8 ([API_SPECIFICATION](../API_SPECIFICATION.md#endpoints-previstos)).
- **`learning_resources`** no es una tabla aparte: las actividades comparten `learning_items` y
  las imágenes son activos con procedencia, como los modelos 3D
  ([DATABASE](../DATABASE.md#esquema-de-la-fase-5-aprendizaje-y-progreso)). **`profiles`**
  queda por decidir: hoy no hay datos de perfil fuera de `users`.
- **Configuración incluida:** el sistema de diseño la tenía prevista «completa en la Fase 5».
  Se hace en su forma básica (tema, idioma, visor 3D y cuenta). La pantalla de perfil queda por
  decidir.
- **Pendientes de pruebas previstos para esta fase:**
  - la auditoría con axe está hecha;
  - la regresión visual del 3D se replantea: el ruido de composición entre versiones de
    Chromium obliga a generar las referencias en el mismo entorno que la CI;
  - las E2E en Firefox y WebKit no se pudieron preparar, porque la red del entorno de
    desarrollo bloquea la descarga de esos navegadores.
- **Módulo 05 Neuroanatomía:** no se incluyó en esta fase. _Corrección del 13-12-2026: el
  responsable aclaró que la neuroanatomía está **aprobada desde la Fase 3** y no es una
  funcionalidad pendiente de autorización; se desarrolla de forma progresiva desde la Fase 6._
- **Rol de revisor académico:** la propuesta del ADR 0025 de imponerlo en el sistema sigue
  pendiente de autorización y **no se implementó**.
- **Proveedor de correo:** no se elige. Producción usa SMTP configurable por variables de
  entorno ([ADR 0028](../decisions/0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md)).
- **Nivel «dominada»:** reservado para la Fase 6; sin evaluaciones no se puede afirmar.

## Propuestas pendientes de confirmación por el revisor académico

1. Estructura didáctica de las actividades: tipos, niveles, objetivos, estructuras clave y
   pasos (RA-12).
2. Significado de «vista» y «estudiada» y criterios de las recomendaciones (RA-13).
3. Contenido de las escenas, en especial la acumulación de lo retirado en las disecciones
   (RA-14).
4. Terminología de la interfaz de aprendizaje y biblioteca (RA-15).
5. Las propuestas de las fases anteriores (RA-01 a RA-09) siguen abiertas.

## Decisiones pendientes del responsable del proyecto

1. **Proveedor de correo** de producción y configuración del dominio (SPF, DKIM y DMARC), antes
   de abrir el registro a usuarios reales.
2. **Rol de revisor académico** impuesto por el sistema (propuesta del ADR 0025).
3. ~~Fase del módulo 05 Neuroanatomía.~~ Resuelto el 13-12-2026: aprobada desde la Fase 3.
4. **Licencia vigente de BodyParts3D:** sigue por verificar en la fuente oficial, que no es
   accesible desde el entorno de desarrollo.
5. **Navegadores de las E2E:** permitir en el entorno la descarga de Firefox y WebKit de
   Playwright, o ejecutarlos solo en la CI.
6. **Cuándo exigir el correo verificado:** hoy no bloquea nada.
7. Siguen abiertas las de fases anteriores: revisor académico, licencia de la terminología,
   equipos de referencia y jurisdicción de privacidad.

## Limitaciones de la verificación

1. **Contenido:** todas las actividades son ficticias. Con contenido real habrá que repetir la
   verificación con el revisor, modelos e imágenes con licencia y actividades revisadas.
2. **Correo real:** probado con el backend de archivos de Django. El envío por SMTP no se ha
   probado contra un proveedor, que aún no existe.
3. **Rendimiento en dispositivos reales:** sin medir (WebGL por software en este entorno). La
   guía no añade coste de pintado: aplica estados que el visor ya tenía.
4. **Navegadores:** solo Chromium.
5. **Accesibilidad:** cubierta por axe y por pruebas de roles, nombres y teclado. Falta la
   revisión con lectores de pantalla y con usuarios.
6. **Windows 11 y GitHub Actions:** esta fase no se ha ejecutado aún en la CI de GitHub; se abre
   una pull request para ello, sin fusión automática.

## Siguiente paso

**Fase 6 (Evaluaciones)**, tras tu autorización: Spotter, cuestionarios, casos clínicos,
resultados y estadísticas, que añadirán el nivel «dominada» al progreso. Antes, la pull request
de esta fase debe pasar la CI en GitHub. Para usar la plataforma con contenido real hacen falta,
en paralelo, el revisor académico, el proveedor de correo y modelos e imágenes con licencia
aprobada.
