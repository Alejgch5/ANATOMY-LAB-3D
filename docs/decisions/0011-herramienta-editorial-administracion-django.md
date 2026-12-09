# 0011. Herramienta editorial de la Fase 2 sobre la administración de Django

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

Los editores anatómicos necesitan crear y revisar contenido muy relacional (estructuras,
nombres, jerarquías, relaciones, detalles, accidentes, variantes, citas, activos 3D). Las
pantallas de edición para la web están previstas para fases posteriores. Hace falta una
herramienta segura ya en la Fase 2.

## Alternativas

1. **Editor propio en React** con una API de escritura completa: la mejor experiencia,
   pero un proyecto de interfaz grande antes de tener el visor (Fases 3-4).
2. **Administración de Django** adaptada: formularios relacionales, búsqueda, filtros e
   historial ya resueltos; aspecto más austero.
3. **CMS externo**: duplicaría el modelo y el control de permisos.

## Decisión

- La administración de Django es la herramienta editorial de la Fase 2.
- **Acceso por roles de la plataforma**, no por `is_staff`: entran ANATOMY_EDITOR y
  SYSTEM_ADMIN (`config/admin.py`). Los permisos de cada modelo también dependen del rol.
- Solo los **borradores** son editables. El resto se muestra en modo lectura, con botones
  para las transiciones disponibles; cada transición pide confirmación y, cuando
  corresponde, una nota.
- Toda alta, cambio y baja, también en las tablas en línea, queda en `audit_logs`.
- Cuentas y auditoría solo para SYSTEM_ADMIN. Un administrador que no es superusuario no
  puede concederse privilegios de superusuario ni modificar a un superusuario.
- La lógica vive en los servicios (`apps/anatomy/services`, `apps/assets/services.py`): la
  administración solo presenta y confirma.

## Justificación

Es la opción con menos riesgo y más rápida para disponer de una herramienta editorial
completa y probada. Al pasar por los mismos servicios, un futuro editor en React podrá
reutilizar las reglas sin duplicarlas.

## Consecuencias

- La interfaz editorial es funcional pero sobria. Se revisará con los editores reales.
- Un editor propio en la web («Administración», pantalla 22) se planificará cuando exista
  el visor, para mapear nodos 3D de forma visual.
- Las pruebas cubren el acceso, la edición en borrador, las transiciones y la auditoría
  (`tests/anatomy/test_admin*.py`).
