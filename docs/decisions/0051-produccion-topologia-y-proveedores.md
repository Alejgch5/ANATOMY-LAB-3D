# 0051. Producción: topología, proveedores y despliegue sin contratar nada

- Estado: Aceptada (la elección de proveedores queda pendiente del responsable)
- Fecha: 2026-12-22

## Problema

La Fase 10 pide un «producto preparado para lanzamiento»: seguridad, pruebas, rendimiento,
despliegue, monitorización, copias de seguridad y documentación final (sección 22 del
documento maestro). La sección 20 fija la infraestructura de producción (frontend en un
hosting compatible, backend en un servidor o una plataforma de contenedores, PostgreSQL
administrado, Redis, almacenamiento S3 compatible, CDN, HTTPS, monitorización, copias de
seguridad y CI/CD) y una regla: **elegir los proveedores después de evaluar costes, requisitos
y disponibilidad, sin contratar servicios de pago durante el desarrollo**.

Además, el responsable no ha autorizado crear ni usar secretos, credenciales ni
infraestructura. Hay que decidir qué se puede dejar listo sin contratar nada y cómo se elige
el proveedor después.

## Alternativas

1. **Elegir ya un proveedor** y escribir el despliegue solo para él. Descartada: incumple la
   regla de la sección 20 (no hay evaluación de costes con datos reales) y exige cuentas y
   credenciales que no están autorizadas.
2. **Dejar el despliegue para cuando haya proveedor.** Descartada: el producto no estaría
   preparado para lanzarse y habría que hacer todo el trabajo técnico con prisas.
3. **Artefactos independientes del proveedor**, probados en la CI, más una matriz de requisitos
   para elegir el proveedor con datos.

## Decisión

Alternativa 3.

- **Dos imágenes de contenedor** ([ADR 0052](0052-imagenes-de-produccion.md)): el backend
  (Gunicorn, y la misma imagen para los workers y `beat` de Celery) y la web (el build estático
  servido por Nginx, que hace también de proxy inverso hacia la API). Toda la configuración llega
  por variables de entorno; las migraciones son un paso de publicación aparte.
- **Mismo origen** para la web y la API (`https://<dominio>/`, `/api/` y `/admin/`), como ya
  estaba decidido: la cookie del refresh token sigue siendo de primera parte con
  `SameSite=Strict` y no hace falta CORS.
- **Dos formas de desplegar los mismos artefactos**:
  - **A. Un VPS con Docker**: `infrastructure/production/compose.yml` levanta la web (que
    termina las peticiones y reparte `/api/`), el backend, un worker y `beat`. PostgreSQL y Redis
    pueden ser administrados (recomendado) o contenedores del mismo servidor. El TLS lo pone la
    CDN o un proxy delante.
  - **B. Plataforma de contenedores y hosting estático**: la imagen del backend en la
    plataforma; el build de la web en un hosting estático o una CDN con las mismas cabeceras y
    reglas de rutas que la configuración de Nginx.
- **Matriz de requisitos para elegir**, en [DEPLOYMENT](../DEPLOYMENT.md#elegir-los-proveedores):
  PostgreSQL 17 administrado con recuperación a un instante dado; Redis 7; almacenamiento S3
  compatible con versiones de objetos y CDN; HTTPS; contenedores; registros conservados;
  región conforme a la política de privacidad pendiente; y el coste mensual estimado con las
  tarifas vigentes al contratar. **No se escriben precios**: cambian y no se han consultado con
  el proveedor, así que no se sustituyen por supuestos.
- **CI/CD**: la CI construye y prueba las dos imágenes en cada envío, sin publicarlas en ningún
  registro. El flujo de publicación (registro de imágenes, entornos de _staging_ y producción con
  aprobación manual) se escribe cuando el responsable elija el proveedor y cree sus credenciales.

## Justificación

- Cumple la regla de no contratar nada y la de no crear infraestructura ni secretos.
- Lo que más tarda (imágenes, configuración segura, salud, registros, copias, pruebas) queda
  hecho y probado; elegir el proveedor se reduce a crear las cuentas, guardar los secretos y
  publicar.
- Con los mismos artefactos, cambiar de proveedor no cambia el código.

## Consecuencias

- El lanzamiento requiere decisiones y acciones del responsable: proveedor, dominio, cuentas y
  secretos (Django, correo, base de datos, almacenamiento y, si se usa, seguimiento de errores).
- El flujo de despliegue continuo es la única pieza del CI/CD que falta; está descrito paso a
  paso en DEPLOYMENT para escribirlo con el proveedor elegido.
- La configuración de referencia de Nginx define las cabeceras y las rutas; en la forma B hay
  que trasladarlas al hosting elegido (documentado).
