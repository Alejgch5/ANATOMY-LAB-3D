# 0053. Observabilidad: registros estructurados, salud y seguimiento de errores opcional

- Estado: Aceptada (el servicio de seguimiento de errores, si se usa, lo elige el responsable)
- Fecha: 2026-12-22

## Problema

Para operar en producción hay que saber si el servicio funciona, qué falló y por qué, sin
exponer datos personales y sin contratar servicios de pago. Hasta la Fase 9 había un endpoint
de salud (`/api/v1/health/`, base de datos y Redis) y registros en texto plano.

## Alternativas

1. **Una plataforma de observabilidad de pago** con agente propio. Descartada: compromete un
   servicio de pago y un proveedor antes de elegirlos.
2. **Solo lo que dé la plataforma** (métricas del contenedor y registros en bruto).
   Insuficiente: no relaciona una petición con sus errores ni vigila las tareas periódicas.
3. **Instrumentación propia y estándar**, sin servicios obligatorios: registros JSON con
   identificador de petición, endpoints de salud para cada nivel y un seguimiento de errores
   opcional compatible con Sentry.

## Decisión

Alternativa 3.

- **Registros JSON en producción** (formateador propio, sin dependencias): hora, nivel,
  registrador, mensaje, identificador de petición y excepción. En desarrollo siguen en texto.
- **`X-Request-ID`**: un middleware acepta el identificador que llega del proxy si es válido
  (hasta 64 caracteres seguros) o crea uno, lo pone en los registros de esa petición y lo
  devuelve en la respuesta, para relacionar un error que reporta alguien con sus registros.
- **Salud por niveles** (API 1.10.0):
  - `/api/v1/health/live/`: el proceso responde (sin dependencias), para reiniciar un
    contenedor colgado;
  - `/api/v1/health/` (ya existía): base de datos y Redis, para decidir si recibe tráfico;
  - `/api/v1/health/scheduler/`: el último latido de las tareas periódicas. `beat` programa
    cada minuto `core.heartbeat`, que ejecuta un worker y guarda la hora en Redis; si tiene
    más de 5 minutos responde `503`. Vigila a la vez `beat` y los workers, de los que dependen
    la caducidad de las suscripciones, la purga de tokens y los resultados de los exámenes.
- **Seguimiento de errores opcional**: con `SENTRY_DSN` definido se activa el SDK de Sentry en
  Django y Celery, sin datos personales (`send_default_pii=False`, sin cuerpos de petición), con
  el entorno y la versión. Sirve con Sentry o con GlitchTip (de código abierto, se puede alojar
  en el propio servidor). Sin `SENTRY_DSN` no se envía nada.
- **Alertas**: un comprobador externo de disponibilidad sobre `/api/v1/health/` y
  `/api/v1/health/scheduler/` (lo configura el responsable con el proveedor elegido).
- No se añade, por ahora, un endpoint de métricas (Prometheus): se propone cuando haya una
  plataforma de métricas elegida.

## Justificación

- Los registros JSON y el identificador de petición sirven con cualquier recolector de
  registros y no cuestan nada.
- Separar vida, preparación y tareas periódicas evita reinicios innecesarios y detecta el fallo
  más silencioso: que `beat` o los workers dejen de funcionar.
- El SDK de Sentry es de código abierto y su uso es opcional; no compromete un proveedor.

## Consecuencias

- Dependencia nueva de ejecución: `sentry-sdk` (licencia MIT), inactiva sin `SENTRY_DSN`.
- La plantilla de los registros cambia en producción (texto → JSON).
- Contrato de la API 1.10.0 (compatible): dos endpoints de salud nuevos.
