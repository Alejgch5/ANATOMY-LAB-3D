# Seguridad

> Controles implementados en las Fases 1 y 2 y pendientes por fase. Requisitos de la sección 16
> del documento maestro.

## Principios

- **La autorización se decide en el backend.** Ocultar un botón en la interfaz nunca es un
  control de seguridad.
- **Seguro por defecto:** todo endpoint exige autenticación salvo que declare lo contrario.
- **Mínimo privilegio y mínimos datos:** solo se guardan los datos necesarios.
- **Sin secretos en el código:** todo secreto llega por variables de entorno.
- **Sin información clínica personal de pacientes** en la plataforma inicial.

## Controles implementados

| Requisito                                    | Implementación                                                                                                                                                                                                                 | Ubicación                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| JWT                                          | Access token de 10 min (HS256) en memoria del cliente; nunca en `localStorage`                                                                                                                                                 | `apps/backend/apps/accounts/tokens.py`, `apps/web/src/stores/sessionStore.ts` |
| Refresh tokens                               | 7 días en cookie `httpOnly`, `SameSite=Strict`, `Path=/api/v1/auth/` y `Secure` (salvo en desarrollo HTTP); rotación en cada uso y lista negra del usado; bloqueo de fila contra rotaciones simultáneas                        | `tokens.py`, `cookies.py`                                                     |
| Control de sesiones                          | Cierre de sesión que invalida el refresh token; renovación única entre pestañas (Web Locks)                                                                                                                                    | `views.py`, `apps/web/src/services/session.ts`                                |
| Hash de contraseñas                          | Argon2id; mínimo 10 caracteres; rechazo de contraseñas comunes, numéricas o parecidas al correo o al nombre                                                                                                                    | `config/settings/base.py`                                                     |
| Permisos por rol                             | `require_roles(...)`; `SYSTEM_ADMIN` y superusuarios tienen acceso; roles en base de datos                                                                                                                                     | `apps/accounts/permissions.py`                                                |
| CSRF                                         | Cabecera `X-Requested-With: XMLHttpRequest` obligatoria en `/api/v1/auth/` (un formulario de otro sitio no puede enviarla) además de `SameSite=Strict`; el resto de la API usa `Authorization`, que el navegador no envía solo | `permissions.py`                                                              |
| CORS                                         | Lista explícita de orígenes; en desarrollo la web usa el mismo origen (proxy de Vite)                                                                                                                                          | `CORS_ALLOWED_ORIGINS`                                                        |
| Rate limiting                                | Anónimos 120/min, usuarios 600/min, registro e inicio de sesión 10/min, con Redis                                                                                                                                              | `THROTTLE_RATE_*`                                                             |
| Validación de entradas                       | Serializadores de DRF con longitudes máximas; correo normalizado; JSON como único formato aceptado                                                                                                                             | `serializers.py`                                                              |
| Inyección SQL                                | ORM de Django con consultas parametrizadas; sin SQL construido con texto del usuario                                                                                                                                           | —                                                                             |
| XSS                                          | React escapa todo el contenido; no se usa `dangerouslySetInnerHTML`; la API solo responde JSON                                                                                                                                 | —                                                                             |
| Redirección abierta                          | `?next=` se normaliza con el analizador de URL y solo admite rutas internas                                                                                                                                                    | `apps/web/src/utils/navigation.ts`                                            |
| Enumeración de cuentas                       | El inicio de sesión no revela si el correo existe                                                                                                                                                                              | `services.py`                                                                 |
| Errores                                      | Formato uniforme sin trazas ni detalles internos; el detalle queda en el registro del servidor                                                                                                                                 | `apps/core/exceptions.py`, `views.py`                                         |
| Cabeceras                                    | `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `X-Frame-Options: DENY`                                                                                                                    | `base.py`                                                                     |
| HTTPS en producción                          | Redirección a HTTPS, HSTS de 1 año (precarga solo explícita), cookies `Secure`, cabecera de proxy configurable                                                                                                                 | `config/settings/production.py`                                               |
| Gestión de secretos                          | Variables de entorno; producción rechaza claves cortas o de desarrollo y exige `DJANGO_ALLOWED_HOSTS`                                                                                                                          | `production.py`                                                               |
| Datos expuestos                              | `/users/me/` solo devuelve id, correo, nombre, roles y fecha de alta del propio usuario                                                                                                                                        | `UserSerializer`                                                              |
| Documentación de la API                      | Desactivada por defecto en producción (`API_DOCS_ENABLED`)                                                                                                                                                                     | `config/api_v1.py`                                                            |
| Detección de reutilización de refresh tokens | Un refresh token auténtico ya rotado que reaparece fuera de un margen de 30 s cierra todas las sesiones del usuario y queda auditado; los tokens falsificados nunca provocan cierres (ADR 0017)                                | `apps/accounts/tokens.py`                                                     |
| Purga de tokens caducados                    | Tarea diaria `accounts.flush_expired_tokens` (Celery beat)                                                                                                                                                                     | `apps/accounts/tasks.py`                                                      |
| Administración por roles                     | Solo ANATOMY_EDITOR y SYSTEM_ADMIN entran, sin depender de `is_staff`; cuentas y auditoría solo para SYSTEM_ADMIN                                                                                                              | `config/admin.py`, `apps/core/admin.py`                                       |
| Escalada de privilegios                      | Quien no es superusuario no puede conceder `is_superuser`, `is_staff`, grupos o permisos ni modificar a un superusuario                                                                                                        | `apps/accounts/admin.py`                                                      |
| Auditoría                                    | `audit_logs` registra transiciones editoriales, altas, cambios y bajas (también en tablas en línea), roles concedidos y retirados y eventos de seguridad. Nunca guarda contraseñas                                             | `apps/core/audit.py`                                                          |
| Integridad editorial                         | Cuatro ojos (quien verifica no envió), solo se edita en borrador, solo se borra lo nunca publicado y la API pública solo sirve contenido publicado                                                                             | `apps/anatomy/services/editorial.py`                                          |
| Datos ficticios                              | Producción no permite publicar ni aprobar datos ficticios (`ANATOMY_ALLOW_FICTITIOUS_CONTENT = False`)                                                                                                                         | `config/settings/production.py`                                               |
| Material de terceros                         | Sin procedencia aprobada que permita el uso comercial, un activo no se aprueba                                                                                                                                                 | `apps/assets/services.py`                                                     |
| Reportes de errores                          | Solo con sesión y sobre contenido publicado; límite de 20 por hora                                                                                                                                                             | `apps/anatomy/api/views.py`                                                   |

Las protecciones de autenticación, cookies, CSRF, permisos, límites de peticiones, errores,
redirección y ajustes de producción (`check --deploy`) tienen pruebas automáticas
([TESTING](TESTING.md)). Dos controles se vigilan en la revisión de código y no con
pruebas: que no haya SQL construido con texto del usuario y que no se use
`dangerouslySetInnerHTML`. La rotación simultánea del mismo refresh token tiene una prueba
de concurrencia real (dos hilos y transacciones verdaderas).

## Decisiones aceptadas

- **`401` esperado al cargar la web sin sesión:** la web intenta renovar la sesión al
  arrancar y, sin cookie, el backend responde `401`. Es inocuo y se documenta así; una
  alternativa futura es una cookie indicadora de sesión no sensible
  ([ADR 0004](decisions/0004-jwt-access-en-memoria-refresh-en-cookie.md)).
- **Access token sin revocación inmediata:** un access token sigue siendo válido hasta que
  caduca (10 min como máximo) aunque se cierre la sesión. Es el compromiso habitual de JWT.

## Pendientes

| Pendiente                                                                                                                                                                                                      | Fase                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Restablecer la contraseña y verificar el correo (**reprogramado** desde la Fase 2: requiere elegir el proveedor de correo, aún no hay usuarios reales y las cuentas de los editores las crea un administrador) | 5 (antes de abrir el registro a usuarios reales) |
| Configurar `DJANGO_NUM_PROXIES` según el proxy real (IP del cliente para los límites)                                                                                                                          | 10                                               |
| Content-Security-Policy y cabeceras en la CDN o el proxy                                                                                                                                                       | 10                                               |
| Escaneo de dependencias (Dependabot o similar) y de secretos en la CI                                                                                                                                          | 10                                               |
| Copias de seguridad cifradas, restauración probada y monitorización                                                                                                                                            | 10                                               |
| Política de privacidad, retención y derechos de los usuarios (jurisdicción por decidir)                                                                                                                        | Antes de datos reales (8)                        |
| Almacenamiento seguro en el móvil (`expo-secure-store`)                                                                                                                                                        | 7                                                |
| Pagos solo mediante proveedor externo, sin datos de tarjetas                                                                                                                                                   | 9                                                |
| Prueba de penetración externa                                                                                                                                                                                  | 10                                               |

## Notificar una vulnerabilidad

No abras una incidencia pública. Escribe al responsable del proyecto por un canal privado
con la descripción, los pasos para reproducirla y su impacto. (Canal oficial por definir
antes del lanzamiento.)
