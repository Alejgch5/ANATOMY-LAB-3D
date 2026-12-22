"""Ajustes para construir la imagen de producción (ADR 0052).

Solo sirven para ``collectstatic`` dentro del Dockerfile: no se conectan a la base de datos ni
necesitan secretos. Nunca se usan para ejecutar la aplicación.
"""

from .base import *
from .base import PRODUCTION_STORAGES

DEBUG = False
SECRET_KEY = "solo-para-construir-la-imagen-no-es-secreto-ni-se-ejecuta-con-ella"  # noqa: S105
STORAGES = PRODUCTION_STORAGES
