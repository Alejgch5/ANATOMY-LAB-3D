# 0042. Sesión en la app nativa: refresh token en el cuerpo y almacenamiento seguro

- Estado: Aceptada
- Fecha: 2026-12-21

## Problema

La web guarda el refresh token en una cookie `httpOnly` y protege los endpoints de sesión con
una cabecera contra CSRF (ADR 0004 y 0017). Una app nativa no tiene ese almacén de cookies
aislado del código ni sufre CSRF, y el documento maestro exige que el móvil use
«almacenamiento seguro para credenciales» (sección 16). La ADR 0004 dejó para la Fase 7 cómo
mantiene la sesión la app.

## Alternativas

1. **Endpoints de sesión para clientes nativos** que devuelven el refresh token en el cuerpo; la
   app lo guarda en el llavero del sistema (Keychain en iOS, Keystore en Android) con
   `expo-secure-store`.
2. Reutilizar los endpoints de la web y gestionar la cookie en la app: depende del almacén de
   cookies de la plataforma, que no es un almacén seguro, y obliga a imitar la cabecera contra
   CSRF sin necesidad.
3. Access token de larga duración sin refresh token: más sencillo, pero un token robado valdría
   días y no habría rotación ni detección de reutilización.

## Decisión

- Nuevos endpoints en `/api/v1/auth/native/`: `register/`, `login/`, `refresh/` y `logout/`.
  Devuelven `{access, refresh, user}` en el cuerpo y **nunca establecen la cookie**.
- No exigen la cabecera contra CSRF de la web: no usan credenciales que el navegador envíe solo,
  así que no hay CSRF posible. Registro e inicio de sesión comparten el límite de peticiones
  `auth` con la web.
- `refresh/` y `logout/` reciben el refresh token en el cuerpo y usan **la misma rotación,
  lista negra y detección de reutilización** que la web (`apps/accounts/tokens.py`, ADR 0017):
  un refresh token ya rotado cierra todas las sesiones del usuario.
- La app guarda el refresh token en `expo-secure-store` (Keychain o Keystore, solo en este
  dispositivo) y el access token **solo en memoria**. Al arrancar renueva la sesión; tras un
  `401` renueva una vez, con una sola petición compartida, y repite la original.
- Cerrar la sesión revoca el refresh token en el servidor y lo borra del dispositivo, aunque no
  haya conexión (en ese caso solo se borra; el token caduca a los 7 días).

## Justificación

- El llavero del sistema es el almacenamiento seguro que pide el documento maestro: cifrado por
  el sistema operativo y fuera del alcance de otras apps.
- Reutilizar la lógica de tokens mantiene una sola política de seguridad para la web y el móvil.
- Los endpoints nativos no debilitan la web: un XSS en la web no puede leer la cookie
  `httpOnly`, que es lo único que acepta `/auth/refresh/`, y los endpoints nativos solo aceptan
  un refresh token presentado en el cuerpo.

## Consecuencias

- El contrato de la API añade cuatro operaciones (versión menor nueva).
- El refresh token del móvil dura lo mismo que el de la web (7 días) y se rota en cada uso.
- Si el dispositivo está comprometido (con root o jailbreak), el llavero puede quedar expuesto;
  se acepta, como en cualquier app que guarda una sesión.
- La verificación del correo y el restablecimiento de la contraseña siguen en la web: los
  enlaces de los correos abren páginas web.
