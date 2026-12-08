# 0008. Desarrollo en Windows 11 con Docker y WSL2 (modos completo e híbrido)

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El equipo desarrolla en Windows 11 con VS Code, pero el backend, la base de datos y la CI
son Linux. Problemas típicos:

- Redis no tiene versión oficial para Windows.
- Celery no admite su pool por defecto en Windows.
- Los finales de línea CRLF rompen los scripts en contenedores.
- Los eventos de archivos de NTFS no llegan a los contenedores.
- Los `node_modules` con binarios nativos difieren entre sistemas.

## Alternativas

1. **Todo nativo en Windows:** PostgreSQL y Redis (sin versión oficial) instalados en el
   equipo; difícil de reproducir e igualar con la CI.
2. **Todo en Docker Compose:** mismas versiones que la CI y arranque con un comando.
3. **Híbrido:** PostgreSQL y Redis en Docker; Django, Celery y Vite nativos, cómodo para
   depurar.
4. **Dev Containers de VS Code:** entorno completo en un contenedor; requiere más
   configuración y conocimiento de la herramienta.

## Decisión

- **Modo A (predeterminado):** Docker Compose con todos los servicios y comprobaciones de
  salud; `node_modules` en volúmenes propios; `VITE_USE_POLLING` opcional para NTFS.
- **Modo B (híbrido):** mismo `.env` con `localhost`; Celery con `--pool=solo` en Windows.
- Se recomienda clonar el repositorio dentro de WSL2 para mejorar el rendimiento.
- `.gitattributes` fuerza LF (CRLF solo en `.ps1`, `.bat` y `.cmd`).
- Scripts de verificación de solo lectura: `scripts/verify-environment.ps1` (PowerShell 5.1+,
  UTF-8 con BOM y CRLF) y `verify-environment.sh`.

## Justificación

Docker iguala versiones entre el equipo, la CI y, más adelante, la producción. El modo
híbrido cubre la depuración sin renunciar a la reproducibilidad de los servicios. Los
problemas propios de Windows quedan resueltos en la configuración, no en la memoria de cada
desarrollador.

## Consecuencias

- Se necesita Docker Desktop con WSL2. Según sus condiciones vigentes (conviene
  confirmarlas), es gratuito para uso personal, educativo y en organizaciones pequeñas, y de
  pago en organizaciones grandes. Alternativas sin ese coste: Docker Engine dentro de WSL2,
  Podman Desktop o Rancher Desktop.
- **Aún no verificado en un equipo Windows 11:** el script `.ps1` y la guía deben
  ejecutarse allí ([informe de la Fase 1](../reports/PHASE_1_REPORT.md)).
- Los Dev Containers quedan como opción futura si el equipo crece.
