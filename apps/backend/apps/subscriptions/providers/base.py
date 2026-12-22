"""Interfaz de los proveedores de pago (ADR 0049).

Un proveedor real se añade escribiendo su adaptador: crear el pago en su página, cancelar o
reanudar una suscripción y leer sus eventos verificando la firma. Lo demás (estados, permisos,
API y web) no depende del proveedor.
"""

from abc import ABC, abstractmethod
from collections.abc import Mapping
from dataclasses import asdict, dataclass
from datetime import datetime
from typing import Any

from ..models import CheckoutSession, Subscription


class ProviderError(Exception):
    """El proveedor no pudo atender la petición."""


class ProviderNotConfiguredError(ProviderError):
    """No hay un proveedor de pago configurado (o no está permitido en este entorno)."""


class InvalidEventError(ProviderError):
    """El evento no está firmado correctamente, ha caducado o no tiene la forma esperada."""


@dataclass(frozen=True)
class CheckoutResult:
    provider_session_id: str
    url: str
    expires_at: datetime


@dataclass(frozen=True)
class ProviderEvent:
    """Evento normalizado: lo mismo para cualquier proveedor."""

    id: str
    type: str
    occurred_at: datetime
    checkout_session: str = ""  # nuestro identificador del pago
    customer: str = ""  # referencia del cliente en el proveedor
    subscription: str = ""  # referencia de la suscripción en el proveedor
    status: str = ""
    current_period_end: datetime | None = None
    cancel_at_period_end: bool = False

    def as_payload(self) -> dict[str, Any]:
        data = asdict(self)
        for key in ("occurred_at", "current_period_end"):
            value = data[key]
            data[key] = value.isoformat() if value else None
        return data


class PaymentProvider(ABC):
    code: str = ""

    @abstractmethod
    def create_checkout(
        self, session: CheckoutSession, *, success_url: str, cancel_url: str
    ) -> CheckoutResult:
        """Crea el pago en la página del proveedor y devuelve adónde enviar a la persona."""

    @abstractmethod
    def set_cancel_at_period_end(self, subscription: Subscription, cancel: bool) -> None:
        """Cancela al final del periodo (o lo deshace) en el proveedor."""

    @abstractmethod
    def parse_event(self, body: bytes, headers: Mapping[str, str]) -> ProviderEvent:
        """Verifica la firma del evento y lo traduce. Lanza InvalidEventError."""
