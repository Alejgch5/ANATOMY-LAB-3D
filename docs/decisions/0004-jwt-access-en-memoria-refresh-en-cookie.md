# 0004. JWT: access token en memoria y refresh token en cookie `httpOnly`

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El documento maestro exige JWT con refresh tokens y control de sesiones. En una aplicación
web, el lugar donde se guardan los tokens determina el riesgo ante XSS (robo de tokens) y
CSRF (peticiones en nombre del usuario). La app móvil (Fase 7) tiene otras necesidades.

## Alternativas

1. **Ambos tokens en `localStorage`:** simple, pero cualquier XSS roba una sesión de días.
2. **Sesiones de Django con cookie, sin JWT:** robusto en web, pero no cumple el requisito
   de JWT y encaja peor con la app móvil.
3. **Access token en memoria y refresh token en cookie `httpOnly`:** el script no puede leer
   el refresh token y el access token dura poco.
4. **Backend-for-frontend** que guarda los tokens en el servidor: más seguro aún, pero añade
   un servicio y estado de sesión.

## Decisión

- Access token JWT de 10 minutos, devuelto en el cuerpo y guardado solo en memoria
  (store de Zustand).
- Refresh token de 7 días en la cookie `alab_refresh` con `HttpOnly`, `SameSite=Strict`,
  `Path=/api/v1/auth/` y `Secure` (salvo en desarrollo por HTTP).
- Rotación en cada renovación, con el token usado en la lista negra y bloqueo de fila
  contra renovaciones simultáneas.
- Los endpoints de `/api/v1/auth/` exigen `X-Requested-With: XMLHttpRequest`.
- La web renueva la sesión al arrancar y tras un `401`, con una sola petición compartida
  entre pestañas (Web Locks), y repite la petición original.
- Web y API se sirven desde el mismo origen (proxy de Vite en desarrollo; proxy o CDN en
  producción).
- **App móvil:** no usa cookies; guardará el refresh token en `expo-secure-store` mediante
  una variante de los endpoints que lo devuelva en el cuerpo. Se decidirá en un ADR de la
  Fase 7.

## Justificación

La alternativa 3 equilibra seguridad y simplicidad:

- Un XSS no puede llevarse el refresh token.
- `SameSite=Strict` y la cabecera obligatoria bloquean el CSRF.
- La vida corta del access token limita el daño si se filtra.
- No hace falta un servicio adicional.

## Consecuencias

- Un visitante sin sesión provoca un `401` esperado en `/auth/refresh/` al cargar la web.
  Se acepta y se documenta; una mejora futura es una cookie indicadora de sesión no
  sensible que evite la petición.
- Cerrar la sesión no invalida el access token vigente (10 minutos como máximo).
- El despliegue debe mantener el mismo origen para web y API ([DEPLOYMENT](../DEPLOYMENT.md)).
- Pendiente:
  - detectar la reutilización de un refresh token e invalidar toda su familia;
  - purgar periódicamente los tokens caducados (`flushexpiredtokens`).
