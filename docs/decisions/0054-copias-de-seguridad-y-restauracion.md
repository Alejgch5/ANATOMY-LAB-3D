# 0054. Copias de seguridad cifradas y restauración probada

- Estado: Aceptada (el almacenamiento de las copias y su clave los gestiona el responsable)
- Fecha: 2026-12-22

## Problema

Los datos que no se pueden regenerar están en PostgreSQL: cuentas, progreso, intentos,
instituciones, cursos, suscripciones, contenido editorial y su auditoría. Los modelos 3D se
pueden regenerar desde sus fuentes (BodyParts3D, Z-Anatomy, Human Reference Atlas) con la
tubería de activos, pero están en el almacenamiento S3. Una copia que nunca se ha restaurado
no se puede dar por buena.

## Alternativas

1. **Solo las copias del proveedor** (PostgreSQL administrado con recuperación a un instante
   dado). Necesarias, pero dependen de la misma cuenta: un error de configuración o la pérdida
   de la cuenta se llevaría también las copias.
2. **Solo copias lógicas propias.** Más lentas de restaurar y con más pérdida posible (hasta la
   última copia).
3. **Las dos**: recuperación a un instante dado del proveedor como primera línea y copias
   lógicas cifradas, fuera de esa cuenta, como segunda, con la restauración probada de forma
   automática.

## Decisión

Alternativa 3.

- **Primera línea**: PostgreSQL administrado con recuperación a un instante dado (requisito de
  la matriz de proveedores, [ADR 0051](0051-produccion-topologia-y-proveedores.md)).
- **Segunda línea**: `scripts/backup/backup-postgres.sh` hace una copia diaria con `pg_dump`
  (formato personalizado, comprimida), la **cifra con `age`** con una clave pública (la privada
  la guarda el responsable fuera del servidor) y, si está configurado, la sube a un
  almacenamiento S3 compatible de **otra cuenta**, con versiones de objetos y retención (30
  diarias y 12 mensuales, propuesta).
- **Restauración**: `scripts/backup/restore-postgres.sh` descifra y restaura en una base de
  datos **vacía** (nunca sobre la de producción) y comprueba que la estructura y los datos
  llegan completos.
- **Restauración probada en la CI**: después de las E2E, la CI hace una copia cifrada de la base
  de datos con los datos de las pruebas, la restaura en otra base de datos vacía y comprueba que
  no faltan migraciones y que coinciden los recuentos de las tablas principales.
- **Simulacro trimestral** de restauración en _staging_ con la copia real, documentado en el
  manual de operación.
- **Activos 3D**: versiones de objetos en el almacenamiento y la tubería de activos para
  regenerarlos; sus sumas SHA-256 están en la base de datos.

## Justificación

- Dos líneas independientes cubren tanto los errores (borrados, migraciones fallidas) como la
  pérdida de la cuenta del proveedor.
- `age` es simple, auditado y de código abierto, con claves públicas: el servidor puede cifrar
  sin poder descifrar.
- Probar la restauración en cada envío detecta pronto una copia inservible (versiones de
  PostgreSQL, extensiones, permisos).

## Consecuencias

- El responsable crea el par de claves de `age`, guarda la privada fuera del servidor y
  configura el almacenamiento de otra cuenta para las copias.
- El objetivo de recuperación propuesto (sujeto a la elección del proveedor): pérdida máxima de
  minutos con la recuperación a un instante dado y de un día con la copia lógica; restaurar en
  menos de una hora.
- El trabajo de la CI se alarga un poco (una copia y una restauración de una base de datos
  pequeña).
