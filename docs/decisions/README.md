# Registro de decisiones de arquitectura (ADR)

Cada decisión relevante se documenta con **Problema, Alternativas, Decisión, Justificación
y Consecuencias** (sección 21 del documento maestro). Un ADR aceptado no se edita para
cambiar la decisión: se crea uno nuevo que lo sustituye y se actualiza el estado del
anterior.

| ADR                                                                       | Decisión                                                                                                                | Estado                                            |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| [0001](0001-monorepo-pnpm-node-24.md)                                     | Monorepositorio con pnpm y Node.js 24 LTS                                                                               | Aceptada                                          |
| [0002](0002-django-5-2-lts.md)                                            | Django 5.2 LTS como versión del backend                                                                                 | Aceptada                                          |
| [0003](0003-typescript-6.md)                                              | TypeScript 6.0 en todo el código TypeScript                                                                             | Aceptada                                          |
| [0004](0004-jwt-access-en-memoria-refresh-en-cookie.md)                   | JWT: access token en memoria y refresh token en cookie `httpOnly`                                                       | Aceptada                                          |
| [0005](0005-roles-en-tablas.md)                                           | Roles de plataforma en tablas `roles` y `user_roles`                                                                    | Aceptada                                          |
| [0006](0006-contrato-openapi-cliente-generado.md)                         | Contrato OpenAPI y cliente TypeScript generado                                                                          | Aceptada                                          |
| [0007](0007-i18n-tipado-minimo.md)                                        | Internacionalización propia, mínima y tipada                                                                            | Aceptada                                          |
| [0008](0008-entorno-windows-docker-wsl2.md)                               | Desarrollo en Windows 11 con Docker y WSL2 (modos completo e híbrido)                                                   | Aceptada                                          |
| [0009](0009-formato-uniforme-de-errores.md)                               | Formato uniforme de errores `{code, detail, errors?}`                                                                   | Aceptada                                          |
| [0010](0010-postgresql-17-redis-7.md)                                     | PostgreSQL 17 y Redis 7 como base de desarrollo y CI                                                                    | Aceptada                                          |
| [0011](0011-herramienta-editorial-administracion-django.md)               | Herramienta editorial de la Fase 2 sobre la administración de Django                                                    | Aceptada                                          |
| [0012](0012-flujo-editorial-y-publicacion-por-instantaneas.md)            | Flujo editorial y publicación mediante instantáneas                                                                     | Aceptada                                          |
| [0013](0013-textos-multilingues-columnas-y-tabla-de-nombres.md)           | Textos multilingües: columnas por idioma y tabla de nombres                                                             | Aceptada                                          |
| [0014](0014-relaciones-canonicas-calificadores-y-accidentes.md)           | Relaciones con sentido canónico, calificadores y accidentes                                                             | Aceptada (reglas pendientes del revisor)          |
| [0015](0015-estructuras-genericas-y-lateralidad-en-el-mapeo.md)           | Estructuras genéricas y lateralidad en el mapeo 3D                                                                      | Aceptada                                          |
| [0016](0016-lectura-publica-del-contenido-anatomico.md)                   | Lectura pública del contenido anatómico publicado                                                                       | Aceptada                                          |
| [0017](0017-deteccion-de-reutilizacion-de-refresh-tokens.md)              | Detección de reutilización de refresh tokens con margen                                                                 | Aceptada                                          |
| [0018](0018-nucleo-del-visor-independiente-de-react.md)                   | Núcleo del visor independiente de React, integrado con React Three Fiber                                                | Aceptada                                          |
| [0019](0019-convencion-de-ejes-y-orden-de-diseccion.md)                   | Convención de ejes y orden de disección por defecto                                                                     | Aceptada (orden pendiente del revisor)            |
| [0020](0020-modelo-ficticio-herramientas-de-activos-y-decodificadores.md) | Modelo geométrico ficticio, herramientas de activos y decodificadores propios                                           | Aceptada                                          |
| [0021](0021-pintado-bajo-demanda-calidad-adaptativa-y-metricas.md)        | Pintado bajo demanda, calidad adaptativa y métricas sin objetivos de FPS                                                | Aceptada (objetivos en el ADR 0027)               |
| [0022](0022-ficha-por-tipo-a-partir-de-relaciones-tipadas.md)             | Ficha anatómica por tipo construida a partir de las relaciones tipadas                                                  | Aceptada (correspondencia pendiente del revisor)  |
| [0023](0023-atlas-rutas-buscador-y-enlace-con-el-visor.md)                | Atlas web: rutas, buscador global y enlace profundo con el visor 3D                                                     | Aceptada                                          |
| [0024](0024-distribucion-del-visor-ficha-barra-inferior-y-arbol.md)       | Distribución del visor: ficha en columna, barra inferior y árbol anatómico                                              | Aceptada                                          |
| [0025](0025-proceso-de-revision-academica.md)                             | Proceso de revisión académica del contenido anatómico                                                                   | Aceptada (revisor por identificar)                |
| [0026](0026-fuentes-de-activos-3d-y-preparacion-con-blender.md)           | Fuentes iniciales de activos 3D, preparación con Blender y ficha obligatoria                                            | Aceptada (BodyParts3D verificada, ADR 0033)       |
| [0027](0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md)         | Perfiles de hardware de referencia y objetivos iniciales de rendimiento                                                 | Aceptada (sujeto a mediciones)                    |
| [0028](0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md)      | Correos de la cuenta: verificación del correo y restablecimiento de la contraseña                                       | Aceptada (proveedor: Resend, ADR 0034)            |
| [0029](0029-contenido-de-aprendizaje-y-su-publicacion.md)                 | Contenido de aprendizaje (lecciones, recorridos y disecciones) y su publicación                                         | Aceptada                                          |
| [0030](0030-escenas-de-los-pasos-y-guia-en-el-visor.md)                   | Escenas de los pasos y guía en el visor 3D                                                                              | Aceptada                                          |
| [0031](0031-progreso-del-estudiante-y-privacidad.md)                      | Progreso del estudiante, estructuras estudiadas, recomendaciones y privacidad                                           | Aceptada                                          |
| [0032](0032-revision-academica-progresiva.md)                             | Revisión académica progresiva con rol propio de revisor                                                                 | Aceptada                                          |
| [0033](0033-esqueleto-real-de-bodyparts3d.md)                             | Esqueleto real de BodyParts3D: modelo, importación y límites                                                            | Aceptada (articulaciones de FMA, ADR 0036)        |
| [0034](0034-correo-con-resend-y-verificacion-obligatoria.md)              | Correo con Resend y verificación del correo al abrir el registro                                                        | Aceptada                                          |
| [0035](0035-e2e-en-tres-navegadores-en-la-ci.md)                          | E2E en Chromium, Firefox y WebKit en la CI                                                                              | Aceptada                                          |
| [0036](0036-fma-como-fuente-de-las-relaciones.md)                         | FMA 5.1.0 como fuente verificable de las relaciones anatómicas                                                          | Aceptada                                          |
| [0037](0037-cuerpo-completo-de-bodyparts3d.md)                            | Cuerpo humano completo de BodyParts3D: inventario, curación, modelo y relaciones                                        | Aceptada                                          |
| [0038](0038-z-anatomy-para-la-anatomia-que-falta.md)                      | Z-Anatomy (CC BY-SA 4.0) para la anatomía que BodyParts3D no tiene, uso académico                                       | Aceptada                                          |
| [0039](0039-human-reference-atlas-para-la-anatomia-femenina.md)           | Human Reference Atlas (CC BY 4.0) para la anatomía femenina                                                             | Aceptada                                          |
| [0040](0040-laboratorio-de-evaluacion.md)                                 | Laboratorio de evaluación: preguntas desde datos verificados e intentos                                                 | Aceptada                                          |
| [0041](0041-visor-movil-en-webview-con-viewer-core.md)                    | Visor 3D móvil: viewer-core en una WebView con interfaz nativa                                                          | Aceptada                                          |
| [0042](0042-sesion-en-la-app-nativa.md)                                   | Sesión en la app nativa: refresh token en el cuerpo y llavero                                                           | Aceptada                                          |
| [0043](0043-contenido-sin-conexion-y-sincronizacion.md)                   | Contenido sin conexión por modelo 3D y sincronización del progreso                                                      | Aceptada                                          |
| [0044](0044-pruebas-de-la-app-en-android-e-ios.md)                        | Pruebas de la app en Android e iOS: Maestro en el emulador y el simulador de la CI                                      | Aceptada                                          |
| [0045](0045-instituciones-membresias-e-invitaciones.md)                   | Instituciones, membresías por rol e invitaciones aceptadas con el correo verificado                                     | Aceptada                                          |
| [0046](0046-cursos-grupos-y-evaluaciones-institucionales.md)              | Cursos, grupos, contenido publicado y evaluaciones del curso no vigiladas                                               | Aceptada                                          |
| [0047](0047-datos-de-estudiantes-en-las-instituciones.md)                 | Datos de estudiantes en las instituciones: minimización y entrada voluntaria                                            | Aceptada (política legal pendiente)               |
| [0048](0048-planes-y-permisos-premium.md)                                 | Planes Free, Plus e Institution y permisos premium calculados en el servidor                                            | Aceptada (contenido Plus real pendiente)          |
| [0049](0049-suscripciones-y-pagos.md)                                     | Suscripciones y pagos: adaptador de proveedor, simulado en desarrollo, sin precios ni tarjetas                          | Aceptada (proveedor y precios pendientes)         |
| [0050](0050-licencias-institucionales.md)                                 | Licencias institucionales: contrato, plazas, Plus incluido y modo de solo lectura                                       | Aceptada                                          |
| [0051](0051-produccion-topologia-y-proveedores.md)                        | Producción: artefactos independientes del proveedor y matriz de requisitos para elegirlo                                | Aceptada (proveedores pendientes del responsable) |
| [0052](0052-imagenes-de-produccion.md)                                    | Imágenes de producción: backend con Gunicorn y WhiteNoise, web con Nginx, cabeceras y CSP                               | Aceptada                                          |
| [0053](0053-observabilidad.md)                                            | Observabilidad: registros JSON, X-Request-ID, salud por niveles y errores opcionales                                    | Aceptada                                          |
| [0054](0054-copias-de-seguridad-y-restauracion.md)                        | Copias de seguridad cifradas con age, fuera de la cuenta, y restauración probada en la CI                               | Aceptada                                          |
| [0055](0055-demostracion-publica.md)                                      | Demostración pública en un servidor con un solo comando: ajustes `demo`, Caddy con HTTPS, sslip.io y reinicio nocturno  | Aceptada                                          |
| [0056](0056-edicion-estatica.md)                                          | Edición estática de la web, sin servidor: exportación de la API, búsqueda pg_trgm en el navegador y página de claude.ai | Aceptada                                          |

## Plantilla

```markdown
# NNNN. Título en forma de decisión

- Estado: Propuesta | Aceptada | Sustituida por NNNN | Descartada
- Fecha: AAAA-MM-DD

## Problema

Qué hay que decidir y por qué ahora.

## Alternativas

1. Opción A: ventajas e inconvenientes.
2. Opción B: ventajas e inconvenientes.

## Decisión

Qué se hace, con el detalle suficiente para aplicarlo.

## Justificación

Por qué esta opción frente a las demás.

## Consecuencias

Qué cambia, qué riesgos se aceptan y qué habrá que revisar más adelante.
```
