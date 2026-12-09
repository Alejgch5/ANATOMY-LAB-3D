# 0017. Detección de reutilización de refresh tokens con margen

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

Los refresh tokens rotan en cada uso (ADR 0004). Si un atacante roba uno y lo usa después
de que el usuario lo haya rotado, el servidor solo lo rechazaba, sin advertir el robo.
Detectar la reutilización y cerrar las sesiones es la práctica recomendada. Sin embargo, una
renovación simultánea legítima (dos pestañas, un reintento de red) también reutiliza un
token recién rotado.

## Alternativas

1. Solo rechazar el token reutilizado (comportamiento de la Fase 1).
2. Cerrar todas las sesiones ante cualquier reutilización: castiga carreras legítimas.
3. **Cerrar todas las sesiones si la reutilización llega fuera de un margen breve.**

## Decisión

- Si un refresh token **auténtico** (firma y caducidad válidas) que ya está en la lista
  negra vuelve a presentarse más de `AUTH_REFRESH_REUSE_LEEWAY_SECONDS` (30 s) después de
  rotarse, se invalidan todos los refresh tokens vigentes del usuario.
- El evento se registra en `audit_logs` (`SECURITY`) y en el registro del servidor.
- Dentro del margen, el token solo se rechaza.
- Los tokens con firma no válida nunca provocan cierres: un atacante no puede cerrar las
  sesiones de otro usuario con un token falso.
- Una tarea diaria de Celery beat purga los refresh tokens caducados.

## Justificación

Limita el daño de un robo y tolera las condiciones de carrera que la web ya evita con Web
Locks pero que pueden darse en otros clientes.

## Consecuencias

- Si un usuario reutiliza un token antiguo de forma legítima (p. ej., restaura una copia del
  navegador), tendrá que volver a iniciar sesión.
- La prueba de concurrencia (`tests/accounts/test_token_security.py`) comprueba que dos
  rotaciones simultáneas dejan una sola ganadora sin cerrar la sesión nueva.
