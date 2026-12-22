"""Registro de proveedores de pago. Hoy solo existe el simulado (ADR 0049)."""

from django.conf import settings

from ..choices import SIMULATED_PROVIDER
from .base import PaymentProvider, ProviderNotConfiguredError


def get_provider(code: str | None = None) -> PaymentProvider:
    """El proveedor configurado (o el pedido, si es el configurado)."""
    configured = settings.BILLING_PROVIDER
    code = code or configured
    if not code or code != configured:
        raise ProviderNotConfiguredError(code or "")
    if code == SIMULATED_PROVIDER and settings.BILLING_SIMULATED_ALLOWED:
        from .simulated import SimulatedProvider

        return SimulatedProvider()
    raise ProviderNotConfiguredError(code)
