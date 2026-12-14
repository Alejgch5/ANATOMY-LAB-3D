# 0034. Correo con Resend y verificación del correo al abrir el registro

- Estado: Aceptada (decisión del responsable del proyecto del 13-12-2026)
- Fecha: 2026-12-14

## Problema

El [ADR 0028](0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md) dejó el proveedor
de correo y el momento de exigir el correo verificado por decidir. El 13-12-2026 el
responsable aprobó Resend para producción —desacoplado, con las credenciales en el entorno, sin
claves en el repositorio y con un modo de prueba en desarrollo— y pidió exigir la verificación
cuando el registro se abra a usuarios reales, con restricciones adecuadas, sin romper el
desarrollo.

## Alternativas

1. **SDK de Resend** como dependencia: acopla el código a un proveedor y añade una dependencia.
2. **Adaptador como backend de correo de Django** con la API HTTP de Resend: la aplicación sigue
   usando la API de correo de Django y el proveedor se elige solo por configuración.
3. **SMTP de Resend:** posible, pero sin claves de idempotencia ni errores tan claros.

## Decisión

- Opción 2: `apps.core.mail.ResendEmailBackend`, con la biblioteca estándar (sin dependencias
  nuevas), solo HTTPS, una `Idempotency-Key` por envío y errores que explican el motivo sin
  mostrar la clave. Producción lo usa por defecto; desarrollo guarda los correos como archivos
  (modo de prueba) y las pruebas, en memoria.
- `RESEND_API_KEY` es un secreto del entorno. Producción no arranca sin ella ni con un remitente
  de buzón gratuito (gmail.com y similares) o sin dominio: el dominio debe verificarse en
  Resend. Crear la cuenta, verificar el dominio y la clave lo hace el responsable.
- `ACCOUNTS_REQUIRE_VERIFIED_EMAIL`, activado por defecto en producción y desactivado en
  desarrollo y pruebas internas: las cuentas sin verificar leen todo, pero **guardar el
  progreso y reportar errores** responden `403 email_not_verified`. `/users/me/` indica si la
  verificación es obligatoria y la web lo explica junto al botón de reenviar el enlace.

## Justificación

Cumple cada requisito de la decisión: proveedor desacoplado, secretos fuera del repositorio,
modo de prueba en desarrollo y verificación solo cuando hay usuarios reales.

## Consecuencias

- Antes de abrir el registro: verificar el dominio en Resend (SPF, DKIM y DMARC) y guardar la
  clave (DEPLOYMENT.md). Sin ellos, producción no arranca.
- Las funciones futuras que escriban datos del usuario (cursos, evaluaciones) deben usar el
  mismo permiso (`HasVerifiedEmailWhenRequired`).
