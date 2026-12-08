# 0019. Convención de ejes y orden de disección por defecto

- Estado: Aceptada (orden de disección pendiente del revisor anatómico)
- Fecha: 2026-12-08

## Problema

Las vistas anatómicas, los planos de corte, la lateralidad y la exportación de los modelos
necesitan una orientación común. La disección virtual necesita un orden de capas de
superficial a profunda, que el documento maestro no fija.

## Alternativas

1. **Orientación libre por modelo**, declarada en el manifiesto: flexible, pero obliga a
   transformar cada activo y multiplica los errores de lateralidad.
2. **Convención única** en posición anatómica, con la que se exportan todos los modelos.
3. **Orden de disección fijo** frente a **orden configurable por activo** con un valor por defecto.

## Decisión

- **Ejes:** Y+ superior, Z+ anterior y X+ izquierda del sujeto (que mira hacia +Z), en metros.
  Vistas: anterior (+Z), posterior (−Z), lateral izquierda (+X), lateral derecha (−X), superior
  (+Y) e inferior (−Y).
- **Planos:** sagital en X, coronal en Z y transversal en Y. Por defecto se conserva la mitad
  negativa del eje (derecha, posterior e inferior) y el usuario puede conservar la otra.
- **Disección:** orden por defecto (propuesta) piel, tejido subcutáneo, fascia, músculos,
  tendones, estructuras linfáticas, venas, arterias, nervios, ligamentos, articulaciones,
  huesos y órganos. Solo cuentan las capas presentes en el modelo. El activo puede definir el
  suyo (`dissectionOrder`).

## Justificación

Una convención única hace predecibles las vistas, los cortes y las etiquetas, y permite
comprobar la lateralidad en las pruebas (el miembro izquierdo del modelo ficticio está en X
positivo). El orden de disección es una cuestión anatómica: se deja configurable y se marca
como propuesta hasta que lo valide el revisor.

## Consecuencias

- La cadena de activos (Blender y glTF Transform) debe exportar con esta orientación.
- El visor muestra «Orden de capas propuesto, pendiente de revisión anatómica».
- Si el revisor define órdenes por región, se guardarán por activo o por región (cambio de
  datos, no de arquitectura).
