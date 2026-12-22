# 0049. Suscripciones y pagos: proveedor por adaptador, sin precios ni datos de tarjeta

- Estado: Aceptada (el proveedor de pagos, los precios y las condiciones son decisiones
  pendientes del responsable)
- Fecha: 2026-12-22

## Problema

El documento maestro pide:

- «Implementar un sistema de suscripciones preparado para integrar un proveedor de pagos.»
- «No almacenar datos de tarjetas directamente.»
- «No establecer precios hasta analizar costos operativos y validar el mercado.»

Ni el proveedor ni los precios están decididos, y el responsable no ha autorizado crear
cuentas, credenciales ni infraestructura de pago. Tampoco están decididos los impuestos, los
términos de contratación ni los reembolsos, y el diseño de Plus necesita revisión legal por
las licencias SA. Aun así, el sistema tiene que funcionar de principio a fin y poder probarse.

## Alternativas

1. **Integrar ya un proveedor concreto** con claves de prueba. Descartada: es una decisión del
   responsable (coste, países, impuestos, ser o no comerciante registrado) y exige crear
   cuentas y secretos que no están autorizados.
2. **Esperar a la decisión.** Descartada: la fase quedaría sin entregable y los permisos Plus
   sin forma de activarse.
3. **Adaptador de proveedor y un proveedor simulado** que solo funciona en desarrollo y
   pruebas, con el mismo recorrido que uno real: pago alojado fuera de la aplicación y eventos
   firmados que confirman cada cambio.

## Decisión

Alternativa 3.

- **Dominio propio, independiente del proveedor**:
  - `Subscription`, con estado normalizado: `ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELED` y
    `EXPIRED`, el fin del periodo y la cancelación al final del periodo;
  - `CheckoutSession`;
  - `BillingCustomer`, que solo guarda la referencia del cliente en el proveedor;
  - `BillingEvent`, que hace idempotente cada evento.
- **Adaptador** (`providers/base.py`): crear un pago, cancelar o reanudar y leer un evento
  verificando su firma, que el adaptador traduce a un evento normalizado. Añadir un proveedor
  real es escribir su adaptador; las vistas, los permisos y la web no cambian.
- **Proveedor simulado** (`BILLING_PROVIDER=simulated`), prohibido en producción:
  - la página de pago es de la web (`/billing/simulated/:id`), anuncia la simulación, no pide
    datos de pago y permite simular un pago correcto, uno rechazado o la cancelación;
  - cada resultado se convierte en un evento firmado (HMAC-SHA256 con marca de tiempo) y pasa
    por el mismo verificador y el mismo procesador que el endpoint de eventos
    `/api/v1/billing/webhooks/simulated/`.
- **Eventos**:
  - firma verificada en tiempo constante, con 5 minutos de tolerancia;
  - un evento repetido no hace nada;
  - un evento más antiguo que el último aplicado no retrocede la suscripción;
  - cada cambio queda en la auditoría.
- **Sin precios**: los planes no tienen importe y la web muestra «Precio por definir». Los
  importes vivirán en el proveedor cuando el responsable los fije.
- **Sin datos de pago**: el pago siempre ocurre en la página del proveedor. ANATOMY LAB 3D solo
  guarda referencias (identificadores del cliente y de la suscripción) y estados.
- **Cobro desactivado por defecto** (`BILLING_ENABLED=False`): sin él, el pago responde
  `503 billing_unavailable` y la web lo explica. En producción solo se podrá activar con un
  proveedor real configurado.
- **Concesiones manuales**: la administración del sistema puede dar Plus sin pago (proveedor
  `manual`, con fecha de fin opcional), con auditoría.
- **App móvil**: muestra el plan y respeta los permisos, pero no vende. Las compras dentro de
  la app (App Store y Google Play) quedan pendientes, igual que las cuentas de desarrollador.
- **Red de seguridad**: la tarea periódica `subscriptions.expire` cierra las suscripciones
  vencidas aunque no llegue el evento del proveedor (con 7 días de gracia si el pago falla).

## Justificación

- Cumple las tres reglas del documento maestro y no compromete servicios de pago ni secretos.
- El simulado recorre las mismas piezas que un proveedor real (página alojada, evento
  firmado, idempotencia, estados), así que las pruebas valen para la integración futura.
- El nombre «simulado», el aviso de la página y el bloqueo en producción evitan confundirlo con
  un cobro real.

## Consecuencias

- **Pendiente del responsable antes de cobrar**, y está en el informe de la fase:
  - el proveedor (criterios: países e impuestos, comerciante registrado o no, página de pago
    alojada, eventos firmados, facturación a instituciones y coste);
  - los precios, tras el análisis de costes;
  - los impuestos y la facturación;
  - los términos de contratación y los reembolsos;
  - la revisión legal de Plus por las licencias SA;
  - la decisión sobre las compras dentro de la app.
- Integrar el proveedor elegido supone escribir su adaptador, guardar su clave y su secreto de
  eventos como secretos del entorno y probarlo con su modo de pruebas.
- Las facturas y los recibos los emitirá el proveedor; la plataforma no los genera.
