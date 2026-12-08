# 0005. Roles de plataforma en tablas `roles` y `user_roles`

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

Hay seis roles (VISITOR, STUDENT, TEACHER, ANATOMY_EDITOR, INSTITUTION_ADMIN y SYSTEM_ADMIN)
con permisos distintos, aplicados en el backend. Un usuario puede tener varios (p. ej.,
docente y editor) y, en la Fase 8, roles dentro de una institución. El documento maestro
incluye la tabla `roles`.

## Alternativas

1. **Un campo de rol en `users`:** simple, pero no admite varios roles.
2. **Grupos y permisos de Django (`auth.Group`):** permisos por modelo que no se
   corresponden con los roles del dominio y mezclan la administración de Django con la
   autorización de la API.
3. **Tablas propias `roles` y `user_roles`** y permisos de DRF por rol.
4. **Biblioteca de RBAC externa:** dependencia adicional sin necesidad actual.

## Decisión

- `roles`: catálogo con el código como clave primaria, creado por una migración de datos.
- `user_roles`: asignaciones con quién y cuándo las concedió; unicidad `(user, role)`.
- `VISITOR` no se guarda: es cualquier petición anónima.
- Permisos de DRF con `require_roles(...)`; `SYSTEM_ADMIN` y los superusuarios tienen acceso
  a todo. El registro asigna `STUDENT`; `createsuperuser` asigna `SYSTEM_ADMIN`.
- Fase 8: los roles institucionales irán en `memberships` (usuario, institución, rol).

## Justificación

Cumple la tabla `roles` del documento maestro, admite varios roles, deja rastro de quién
concedió cada uno y no añade dependencias. Las comprobaciones son explícitas y fáciles de
probar (`tests/accounts/test_permissions.py`).

## Consecuencias

- Los roles se asignan hoy desde la administración de Django; la interfaz de gestión
  llegará con la Fase 8.
- Los cambios de roles deberán registrarse en `audit_logs` (Fase 2).
- Los grupos de Django solo se usan para el panel de administración.
