"""Demostración pública (ADR 0055): la configuración de producción con los datos de ejemplo.

Conserva todos los controles de producción (secretos obligatorios, HTTPS, cookies seguras,
registros JSON, límites de peticiones...) y cambia solo lo necesario para enseñar el producto
completo a quien lo visite:

- publica los datos FICTICIOS de desarrollo, siempre marcados como tales, junto a la anatomía
  real, que sigue pendiente de revisión académica;
- el pago es el proveedor SIMULADO: no cobra ni pide datos de pago;
- no se envía ningún correo (se descartan) y el progreso no exige confirmar el correo.

No es la producción: sus datos se restablecen cada noche desde una instantánea
(infrastructure/demo/reset.sh).
"""

import os

from django.core.exceptions import ImproperlyConfigured

# Sin correo: production.py solo exige la clave de Resend cuando se usa Resend.
DISCARD_EMAIL_BACKEND = "django.core.mail.backends.dummy.EmailBackend"
os.environ.setdefault("EMAIL_BACKEND", DISCARD_EMAIL_BACKEND)

from .production import *  # noqa: E402
from .production import BILLING_SIMULATED_WEBHOOK_SECRET  # noqa: E402

DEMO_MODE = True

EMAIL_BACKEND = DISCARD_EMAIL_BACKEND
ACCOUNTS_REQUIRE_VERIFIED_EMAIL = False

ANATOMY_ALLOW_FICTITIOUS_CONTENT = True

BILLING_ENABLED = True
BILLING_PROVIDER = "simulated"
BILLING_SIMULATED_ALLOWED = True
# La clave firma los pagos simulados: con la de desarrollo (pública en el repositorio),
# cualquiera podría fabricar un pago.
_DEVELOPMENT_WEBHOOK_SECRET = "solo-para-desarrollo-no-es-secreto"  # noqa: S105
if (
    BILLING_SIMULATED_WEBHOOK_SECRET == _DEVELOPMENT_WEBHOOK_SECRET
    or len(BILLING_SIMULATED_WEBHOOK_SECRET) < 32
):
    raise ImproperlyConfigured(
        "BILLING_SIMULATED_WEBHOOK_SECRET debe ser aleatorio y de 32 caracteres o más en la "
        "demostración: firma los pagos simulados."
    )
