# 0050. Licencias institucionales: contrato, plazas y modo de solo lectura

- Estado: Aceptada (las condiciones comerciales las fija el responsable en cada contrato)
- Fecha: 2026-12-22

## Problema

El plan INSTITUTION agrupa lo que la Fase 8 construyó: panel docente, cursos, grupos,
evaluaciones institucionales, informes y administración de usuarios. Hay que decidir:

- cómo obtiene una universidad ese plan;
- qué pasa cuando no lo tiene o caduca;
- si limita el número de personas;
- si sus miembros reciben también Plus.

## Alternativas

1. **Pago con tarjeta en la web**, como Plus. Descartada como vía principal: las universidades
   compran por contrato, orden de compra y factura, con importes por plazas que se negocian.
2. **Licencia que registra la administración del sistema** según el contrato firmado, con
   fechas, plazas y condiciones.

## Decisión

Alternativa 2.

- **Licencia (`InstitutionLicense`)**: institución, inicio y fin (sin fin si el contrato es
  indefinido), plazas de estudiantes y de docentes (vacío es sin límite), si incluye Plus para
  sus miembros, referencia del contrato, notas y suspensión. Solo la gestiona la
  administración del sistema, en la administración de Django, con auditoría.
- **Una licencia está vigente** si hoy está entre su inicio y su fin y no está suspendida.
- **Sin licencia vigente, la institución queda en solo lectura:**
  - se sigue viendo todo: miembros, cursos, calificaciones, CSV, estadísticas e informe;
  - se puede limpiar: quitar miembros, estudiantes y docentes, anular invitaciones y salir de
    un curso;
  - no se puede crear nada ni avanzar (`403 license_required`): invitar, aceptar invitaciones,
    cambiar roles, crear o editar cursos, grupos, módulos y elementos, cambiar el código,
    entrar con el código ni empezar intentos.
  - Nadie pierde sus datos por una licencia vencida.
- **Plazas**: entrar con el código, aceptar una invitación o recibir el rol de estudiante (o de
  docente) comprueba las plazas. Sin plazas libres, responde `409 seats_exhausted`. La
  administración institucional no ocupa plaza.
- **Plus para los miembros**: si la licencia lo incluye (por defecto, sí), sus estudiantes,
  docentes y administración tienen las funciones Plus mientras sean miembros y la licencia
  esté vigente ([ADR 0048](0048-planes-y-permisos-premium.md)).
- **Informes**: `GET /institutions/{id}/report.csv` exporta, para la administración, las
  cifras agregadas por curso, sin datos individuales ([ADR 0047](0047-datos-de-estudiantes-en-las-instituciones.md)).

## Justificación

- Refleja cómo contratan las universidades y no exige un proveedor de pagos.
- El modo de solo lectura protege los datos y la continuidad académica: un retraso en la
  renovación no borra cursos ni calificaciones.
- Las plazas y el Plus incluido se fijan por contrato, sin suponer condiciones comerciales.

## Consecuencias

- La institución FICTICIA de desarrollo tiene una licencia vigente, sin límite de plazas y con
  Plus incluido.
- La web muestra la licencia (vigencia y plazas) a la administración y al profesorado, y avisa
  del modo de solo lectura.
- Las condiciones de cada contrato (precio, plazas y duración) son decisiones comerciales del
  responsable.
- Una licencia sin fin no caduca sola: hay que suspenderla.
