# 0028. Correos de la cuenta: verificación del correo y restablecimiento de la contraseña

- Estado: Aceptada (el proveedor de correo de producción sigue pendiente)
- Fecha: 2026-12-13

## Problema

El responsable del proyecto aprobó el 9 de diciembre de 2026 que la verificación del correo y el
restablecimiento de la contraseña, reprogramados desde la Fase 2, se hicieran en la Fase 5.
Hay que decidir cómo son los enlaces, cómo se envían los correos, qué se muestra a quien pide
un enlace y cómo se prueba todo sin un proveedor de correo real, que aún no está elegido.

## Alternativas

1. **Tokens propios guardados en la base de datos** (tabla de enlaces con caducidad): permiten
   revocarlos uno a uno, pero añaden una tabla, su limpieza periódica y más superficie de
   ataque.
2. **Tokens firmados sin estado** con las herramientas de Django (`signing` y
   `PasswordResetTokenGenerator`): sin tablas nuevas, con caducidad y de un solo uso en el caso
   de la contraseña, porque el token depende de su hash.
3. **Un servicio externo de identidad** (enlaces mágicos, verificación gestionada): exige
   elegir un proveedor y cambiar la autenticación de la Fase 1 (ADR 0004).

## Decisión

Opción 2:

- **Verificación del correo:** objeto firmado con `django.core.signing` (sal
  `accounts.email-verification`) con el identificador del usuario y su dirección. Caduca a los
  3 días (`ACCOUNT_EMAIL_VERIFICATION_MAX_AGE`) y deja de valer si el correo cambia. Verificar
  es idempotente. El campo `users.email_verified_at` guarda cuándo se verificó y se vacía si
  cambia la dirección.
- **Restablecimiento:** `PasswordResetTokenGenerator` de Django, con 1 hora de validez
  (`PASSWORD_RESET_TIMEOUT`). El enlace lleva `uid.token`. Cambiar la contraseña invalida el
  token (es de un solo uso), aplica las reglas de contraseñas de la Fase 1, **cierra todas las
  sesiones** (revoca los refresh tokens) y marca el correo como verificado, porque usar el
  enlace demuestra el acceso al buzón.
- **Sin enumeración de cuentas:** pedir el restablecimiento responde siempre `202` con el
  mismo mensaje, exista o no la cuenta; el envío es asíncrono, así que la respuesta tampoco
  tarda más si existe. Los enlaces no válidos, caducados o ya usados dan el mismo error.
- **Envío asíncrono** con Celery (`send_account_email`): la tarea recibe el tipo, el usuario y
  el idioma, y **genera el token al enviar**, de modo que el enlace no pasa por el broker. Se
  reintenta ante errores de red. Como máximo un correo de cada tipo por cuenta y minuto
  (`ACCOUNT_EMAIL_COOLDOWN`), sin cambiar la respuesta de la API.
- **Correos** en texto y HTML, en el idioma de la petición (`Accept-Language`), con enlaces a
  la web (`WEB_APP_URL`, que en producción tiene que ser HTTPS o la aplicación no arranca).
- **Backend de correo por entorno:** archivos en desarrollo (`apps/backend/tmp/emails`, que
  las E2E leen para seguir los enlaces), memoria en las pruebas y SMTP configurable por
  variables de entorno en producción. **No se elige proveedor**: es una decisión del
  responsable.
- **API** (contrato 1.4.0): `POST /auth/email/verify/`, `POST /auth/email/verification/`
  (reenviar, con sesión; `409 already_verified` si ya lo está), `POST /auth/password/reset/` y
  `POST /auth/password/reset/confirm/`. Comparten el límite de peticiones `auth` (10 por minuto
  en producción) y las anónimas no usan la sesión.
- **Web:** `/forgot-password`, `/reset-password` y `/verify-email`, públicas. Al leer el código
  del enlace, la página lo guarda en memoria y **lo quita de la dirección**: no queda en el
  historial ni viaja en la cabecera `Referer`. El panel avisa si falta verificar el correo y
  permite reenviar el enlace.
- La verificación **no bloquea nada todavía**: ninguna función la exige. Cuándo exigirla (por
  ejemplo, para inscribirse en cursos institucionales, Fase 8) queda por decidir.

## Justificación

Las herramientas de Django están auditadas, no necesitan almacenamiento y ya resuelven la
caducidad y el uso único. El envío asíncrono evita que un fallo del proveedor bloquee la
petición y que el tiempo de respuesta revele si la cuenta existe. El backend de archivos permite
probar los enlaces reales de principio a fin sin depender de un servicio externo.

## Consecuencias

- Un enlace de verificación no se puede revocar antes de que caduque; no es un riesgo, porque
  solo confirma la dirección que ya figura en la cuenta.
- Antes de abrir el registro a usuarios reales hay que **elegir el proveedor de correo** y
  configurar SPF, DKIM y DMARC del dominio (Fase 10). Sin eso los correos pueden acabar en
  spam.
- Las plantillas son provisionales: su texto definitivo y la identidad visual se revisarán con
  el resto de la interfaz.
- El límite de las peticiones de cuenta es de 30 por minuto en desarrollo para poder repetir
  las E2E ([SECURITY](../SECURITY.md)).

## Actualización del 13-12-2026

Proveedor de producción: Resend, con un adaptador desacoplado; la verificación del correo se
exige al abrir el registro a usuarios reales. Ver
[ADR 0034](0034-correo-con-resend-y-verificacion-obligatoria.md).
