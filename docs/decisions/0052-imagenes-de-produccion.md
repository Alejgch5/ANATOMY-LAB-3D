# 0052. Imágenes de producción del backend y de la web

- Estado: Aceptada
- Fecha: 2026-12-22

## Problema

Hasta la Fase 9 solo había imágenes de desarrollo: el backend con `runserver` y el código
montado, y la web con el servidor de Vite. Para producción hacen falta imágenes inmutables,
sin privilegios, con los estáticos resueltos, comprobación de salud y cabeceras de seguridad,
y decidir quién sirve los estáticos de la administración de Django.

## Alternativas

- **Estáticos de la administración**: (a) un proxy o la CDN desde un volumen compartido;
  (b) WhiteNoise dentro de Django; (c) subirlos al almacenamiento S3.
- **Web**: (a) solo un hosting estático; (b) una imagen con Nginx que sirve el build y hace de
  proxy inverso hacia la API; (c) servir la web desde Django.

## Decisión

- **Backend** (`infrastructure/docker/backend/Dockerfile`, etapa `production`):
  - Python 3.13 slim con las dependencias de `requirements/prod.txt`; las traducciones se
    compilan y los estáticos se recogen al construir la imagen (ajustes `config.settings.build`,
    sin secretos).
  - **WhiteNoise** (b) sirve los estáticos de la administración con nombres con huella y caché
    larga: funciona igual en un VPS y en cualquier plataforma, sin volúmenes compartidos.
  - Usuario sin privilegios (`app`, uid 10001) y Gunicorn (`gunicorn.conf.py`: procesos según
    `WEB_CONCURRENCY`, tiempos de espera, registro de accesos por la salida estándar).
  - `HEALTHCHECK` con `manage.py healthcheck --http`, que pide la salud de vida al propio
    Gunicorn con un `Host` permitido.
  - La misma imagen ejecuta los workers (`celery worker`) y `beat` (`celery beat`, una sola
    instancia) con otro comando. Las migraciones **no** se aplican al arrancar: son un paso de
    publicación (`manage.py migrate`) para que varias réplicas no compitan.
- **Web** (`infrastructure/docker/web/Dockerfile`, etapa `production`), alternativa (b):
  - construye `@anatomy-lab/web` con Node 24 y sirve `dist/` con Nginx sin privilegios
    (puerto 8080);
  - `/assets/` con caché inmutable de un año (nombres con huella), `/decoders/` con un día (no
    llevan huella), `.wasm` como `application/wasm`, `index.html` sin caché y las rutas de la
    SPA con vuelta a `index.html`;
  - los mapas de código (`*.map`) se generan pero no se sirven;
  - proxy inverso de `/api/`, `/admin/` y `/static/` hacia el backend
    (`BACKEND_UPSTREAM`) con `X-Forwarded-For` y `X-Forwarded-Proto`;
  - cabeceras de seguridad y **Content-Security-Policy** en lo que sirve Nginx (la API ya
    las pone Django). La CSP admite el origen de los activos 3D (`ASSETS_ORIGIN`), los
    decodificadores WebAssembly (`'wasm-unsafe-eval'`) y los workers de los cargadores
    (`blob:`) que necesita el visor;
  - `/healthz` para la comprobación de salud del contenedor.

## Justificación

- WhiteNoise evita depender de un volumen o de un segundo servicio para unos pocos archivos de
  la administración; los activos pesados (modelos 3D) siguen en el almacenamiento S3 con CDN.
- Una imagen de la web con Nginx da una referencia completa y probada de cabeceras, caché y
  rutas: vale tal cual en un VPS y documenta qué trasladar a un hosting estático.
- Aplicar las migraciones como paso aparte es lo seguro con más de una réplica y permite el
  patrón expandir-contraer.

## Consecuencias

- Una dependencia nueva de ejecución: `whitenoise` (licencia MIT).
- La CI construye las dos imágenes y comprueba que arrancan, responden a la salud, sirven las
  cabeceras y la CSP, y que la web funciona con la CSP activa.
- Cambiar la CSP exige probar el visor (WebGL, decodificadores y workers) con ella.
