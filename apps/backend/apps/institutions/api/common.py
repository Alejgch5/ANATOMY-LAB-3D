"""Traducción de los errores de los casos de uso al formato uniforme de la API (ADR 0009)."""

from collections.abc import Iterator
from contextlib import contextmanager

from django.core.exceptions import ValidationError
from rest_framework import exceptions, status
from rest_framework.exceptions import ErrorDetail

from apps.core.exceptions import ErrorResponseSerializer

from ..courses import validation_messages
from ..errors import InstitutionError

ERROR = ErrorResponseSerializer
TAGS_INSTITUTIONS = ["institutions"]
TAGS_COURSES = ["courses"]


class BadRequest(exceptions.APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "bad_request"


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"


@contextmanager
def translate_errors() -> Iterator[None]:
    try:
        yield
    except ValidationError as error:
        raise exceptions.ValidationError(validation_messages(error)) from error
    except InstitutionError as error:
        message = str(error.message)
        if error.field:
            raise exceptions.ValidationError(
                {error.field: [ErrorDetail(message, code=error.code)]}
            ) from error
        if error.status == status.HTTP_403_FORBIDDEN:
            raise exceptions.PermissionDenied(detail=message, code=error.code) from error
        if error.status == status.HTTP_400_BAD_REQUEST:
            raise BadRequest(detail=message, code=error.code) from error
        raise Conflict(detail=message, code=error.code) from error
