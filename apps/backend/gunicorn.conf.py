"""Gunicorn en producción (ADR 0052): ajustes por entorno y registros por la salida estándar."""

import multiprocessing
import os

bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"
# Por defecto, 2 procesos por CPU más 1, con un máximo de 8 (la plataforma puede fijarlo).
workers = int(os.environ.get("WEB_CONCURRENCY", min(multiprocessing.cpu_count() * 2 + 1, 8)))
threads = int(os.environ.get("GUNICORN_THREADS", "1"))
timeout = int(os.environ.get("GUNICORN_TIMEOUT", "60"))
graceful_timeout = 30
keepalive = 5
# El latido de los procesos en memoria (el sistema de archivos de la imagen es de solo lectura).
# Gunicorn crea ahí archivos con nombres únicos; es lo que recomienda para contenedores.
worker_tmp_dir = "/dev/shm"  # noqa: S108
# Reciclar los procesos de vez en cuando contiene las fugas de memoria lentas.
max_requests = int(os.environ.get("GUNICORN_MAX_REQUESTS", "1000"))
max_requests_jitter = 100
accesslog = "-"
errorlog = "-"
# JSON sin la consulta (los enlaces de los correos llevan tokens) ni el agente de usuario.
access_log_format = (
    '{"time":"%(t)s","method":"%(m)s","path":"%(U)s","status":%(s)s,"bytes":%(B)s,'
    '"duration_ms":%(M)s,"request_id":"%({x-request-id}o)s"}'
)
