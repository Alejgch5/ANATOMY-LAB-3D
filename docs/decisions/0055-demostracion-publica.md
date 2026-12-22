# 0055. Demostración pública en un servidor, con un solo comando

- Estado: Aceptada
- Fecha: 2026-12-22

## Problema

El responsable quiere enseñar ANATOMY LAB 3D a todo el mundo en internet. La Fase 10 dejó las
imágenes de producción, el compose de un servidor y la guía de despliegue, pero no hay ningún
entorno desplegado. Además, en producción no se pueden publicar los datos FICTICIOS, el pago
simulado está prohibido y los correos exigen Resend con un dominio propio: con esas reglas, una
demostración solo enseñaría el atlas y el visor (lecciones, evaluaciones, casos y cursos solo
existen hoy como ejemplos de desarrollo).

Decisiones del responsable del 22-12-2026: demostración pública en internet en **un servidor
con Docker** que él crea, con una **dirección gratuita** (sin comprar dominio), con **todo el
contenido** (los ejemplos FICTICIOS marcados) y con **cuentas de demostración**. Él crea la
cuenta y el servidor; los secretos no pueden pasar por el chat ni por GitHub.

## Alternativas

1. **Desplegar la producción tal cual.** Descartada: sin los ejemplos, la demostración no enseña
   la mayor parte del producto, y abrir la producción a datos ficticios rompería sus reglas.
2. **Plataforma gestionada** (Render, Fly.io...). Descartada por el responsable: exige adaptar el
   despliegue a sus servicios y guardar sus tokens como secretos.
3. **Un entorno de demostración aparte**, con los mismos artefactos y controles que producción y
   tres excepciones explícitas, instalado con un solo comando en el servidor.

## Decisión

Alternativa 3.

- **Ajustes `config.settings.demo`**: importan `production` (secretos obligatorios, HTTPS,
  cookies seguras, registros JSON, límites de peticiones, comprobación de `check --deploy`) y
  cambian solo tres cosas: se publican los datos FICTICIOS (siempre marcados), el pago es el
  proveedor SIMULADO (con una clave de firma aleatoria; la de desarrollo se rechaza) y los correos
  se descartan, sin exigir el correo confirmado. `DEMO_MODE = True` solo existe aquí.
- **Superposición del compose** (`infrastructure/demo/compose.demo.yml`): **Caddy** delante de la
  web con HTTPS automático (Let's Encrypt), los modelos 3D versionados del repositorio servidos
  por la propia web en `/modelos/` (mismo origen: la CSP no cambia) y los ajustes de la
  demostración en el backend, el worker y `beat`. PostgreSQL y Redis, en el mismo servidor.
- **Dirección gratuita**: `<ip-con-guiones>.sslip.io`, que resuelve a la IP pública del servidor
  y admite certificados de Let's Encrypt. Un dominio propio se pasa con `DEMO_DOMAIN`.
- **Instalador de un comando** (`infrastructure/demo/install.sh`): instala Docker si falta,
  descarga el código, genera los secretos **en el servidor** (`.env` solo legible por root),
  construye las imágenes, migra, arranca, carga los datos con `setup_demo`, toma una instantánea
  de la base de datos y programa el reinicio nocturno, y termina con la prueba de humo por HTTPS.
  Es idempotente: repetirlo conserva los secretos y los datos.
- **`setup_demo`** (solo con `DEMO_MODE`): contenido FICTICIO, la universidad de ejemplo con sus
  tres cuentas de demostración, la anatomía real (BodyParts3D, Z-Anatomy, HRA y relaciones de
  FMA) y la cuenta del responsable. Las cuentas editoriales ficticias que firman las
  publicaciones se quedan **sin contraseña**: sus permisos no se reparten.
- **Reinicio nocturno** (`reset.sh`, temporizador de systemd a las 04:00): restaura la
  instantánea, vacía Redis y migra. Lo que cambien los visitantes con las cuentas compartidas
  (contraseñas incluidas) dura como mucho un día. `update.sh` actualiza a la última versión de la
  rama (reinicia, trae el código y repite el instalador).
- **La CI lo prueba en cada envío** (trabajo «Demostración pública»): el instalador completo con
  `localhost` (Caddy firma con su CA local), E2E en el navegador por HTTPS con la CSP vigilada y
  el reinicio nocturno.

## Justificación

- Enseña el producto completo sin tocar las reglas de producción: las excepciones viven en un
  módulo de ajustes aparte y el comando que carga los ejemplos se niega a funcionar fuera de él.
- Los secretos nacen y se quedan en el servidor del responsable.
- Reutiliza exactamente las imágenes y el compose que ya prueba la CI (forma A del ADR 0051).

## Consecuencias

- La demostración no es la producción: datos de ejemplo, pago simulado, sin correos y reinicio
  diario. Los visitantes ven los avisos de contenido FICTICIO y de revisión académica pendiente.
- Las cuentas de demostración comparten contraseña: cualquiera con ella puede cambiar datos de
  la universidad de ejemplo hasta el siguiente reinicio.
- Hallazgo para producción: la web solo reenvía `/api/`, `/admin/` y `/static/` al backend, así
  que una administración fuera de `/admin/` quedaba inaccesible. Producción exige ahora
  `DJANGO_ADMIN_URL` bajo `admin/` (p. ej., `admin/gestion-xxxxxxxx/`).
- El coste es el del servidor que contrate el responsable; se recomienda 2 vCPU, 4 GB de memoria
  y 40 GB de disco (las imágenes se construyen en el propio servidor).
