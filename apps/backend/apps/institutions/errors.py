"""Errores de los casos de uso de la plataforma universitaria.

Las vistas los traducen al formato uniforme de la API (ADR 0009): 400 si el dato es inválido,
403 si falta un permiso o una condición de la cuenta, 409 si el estado no lo permite.
"""

from typing import Any


class InstitutionError(Exception):
    """Error de un caso de uso, con un código estable para los clientes."""

    status = 409

    def __init__(self, code: str, message: Any, field: str | None = None):
        super().__init__(str(message))
        self.code = code
        self.message = message
        self.field = field


class InvalidDataError(InstitutionError):
    status = 400


class ForbiddenError(InstitutionError):
    status = 403


class ConflictError(InstitutionError):
    status = 409
