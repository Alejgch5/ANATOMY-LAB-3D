# 0030. Escenas de los pasos y guía en el visor 3D

- Estado: Aceptada
- Fecha: 2026-12-13

## Problema

Cada paso de una lección, un recorrido o una disección debe mostrar algo concreto en el modelo
3D: una vista, unas estructuras seleccionadas, otras ocultas o retiradas. Hay que decidir cómo
se describe ese estado, quién lo valida y cómo lo reproduce el visor sin acoplar el núcleo
(ADR 0018) a la web.

## Alternativas

1. **Guardar el estado completo del visor** (cámara exacta, materiales...): frágil cuando el
   modelo cambia y difícil de revisar.
2. **Escena declarativa con identificadores de estructuras:** qué se ve, no cómo se pinta; el
   visor decide la cámara exacta a partir del modelo cargado.
3. **Scripts de animación por paso:** muy flexibles, pero ejecutan contenido como código.

## Decisión

Opción 2. Una **escena** es un objeto JSON con claves opcionales:

| Clave              | Valor                                                     |
| ------------------ | --------------------------------------------------------- |
| `view`             | Vista de la cámara (`ANTERIOR`, `POSTERIOR`, `LEFT`...)   |
| `focus`            | Estructuras que encuadra la cámara (aunque estén ocultas) |
| `select`           | Selección (la ficha muestra la primera)                   |
| `hide`             | Estructuras ocultas                                       |
| `isolate`          | `{ ids, mode }` con `mode` `hide` o `ghost` (translúcido) |
| `dissection_level` | Capas retiradas con el control de disección (0-20)        |
| `labels`           | Etiquetas: `none`, `selection` o `all`                    |

- **Validación en tres puntos:** el backend comprueba la forma al guardar (como mucho 100
  identificadores por lista); al enviar a revisión, que las estructuras estén en el modelo 3D
  de la actividad; y el núcleo del visor vuelve a sanear la escena al recibirla
  (`sanitizeScene`), porque el visor no confía en la red.
- **Escena efectiva** calculada al publicar (ADR 0029): en un recorrido, la estructura de la
  parada queda seleccionada y encuadrada; en una disección, las estructuras retiradas **se
  acumulan** de un paso al siguiente y las que hay que identificar quedan seleccionadas.
- **Núcleo:** `AnatomyViewer.applyScene(scene)` parte siempre del estado inicial del modelo (no
  del paso anterior) y devuelve las estructuras de la escena que no están en el modelo, para
  avisar de ello. La cámara se mueve con la animación del visor, o sin ella si el usuario pide
  menos movimiento.
- **Web:** el visor abre la guía con `?leccion=`, `?recorrido=` o `?diseccion=` y el paso con
  `?paso=` (empieza en 1), en español como `?estructura=` (ADR 0023):
  - el estado de la guía vive en el espacio de trabajo del visor, no en su pestaña, para no
    perder el paso al cambiar de pestaña;
  - cada paso se refleja en la dirección (sin crear entradas en el historial) y se anuncia a
    los lectores de pantalla;
  - sin `?paso=`, con sesión, se abre en el paso guardado (ADR 0031);
  - si la actividad usa otro modelo, se ofrece abrirlo, y «Salir de la guía» vuelve al visor
    normal.

## Justificación

La escena declarativa es revisable por personas, sobrevive a cambios de geometría y no ejecuta
código del contenido. Partir siempre del estado inicial hace que cada paso sea reproducible
abriéndolo directamente. Sanear en el núcleo mantiene la garantía aunque mañana otra
aplicación (la móvil, Fase 7) consuma las mismas escenas.

## Consecuencias

- La cámara exacta no se puede fijar desde el contenido; si la revisión lo pide, se añadiría
  una clave nueva sin romper las escenas existentes.
- Reaplicar una escena descarta lo que el usuario cambió a mano en ese paso. Por eso la guía
  ofrece «Volver a mostrar el paso» en lugar de reaplicarla sola.
- Las escenas usan identificadores de estructuras, no nombres de nodos: dependen del mapeo
  verificado del modelo (ADR 0015).
