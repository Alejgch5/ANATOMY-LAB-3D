# 0023. Atlas web: rutas, buscador global y enlace profundo con el visor 3D

- Estado: Aceptada
- Fecha: 2026-12-09

## Problema

La Fase 4 pide API, selección anatómica, fichas, relaciones, buscador y navegación, y la
primera demostración funcional exige pasar de una región anatómica al modelo 3D, consultar
fichas y volver a ellas. Hay que decidir cómo se organizan las páginas, cómo se enlazan con el
visor y cómo funciona la búsqueda.

## Alternativas

1. **Todo dentro del visor:** exploradores y fichas como paneles del visor 3D. No hay
   direcciones que compartir para una ficha y quien solo quiere leer descarga Three.js.
2. **Páginas del atlas y visor enlazados:** páginas ligeras para explorar y leer, y un enlace
   profundo que abre el visor con una estructura seleccionada.
3. **Páginas generadas en el servidor:** mejor para buscadores web, pero duplica la
   presentación y no encaja con la arquitectura actual (SPA y API).

## Decisión

Opción 2:

- **Rutas** (en inglés, como `/viewer` o `/login`): `/atlas` (inicio con buscador, sistemas,
  árbol de regiones y modelos), `/atlas/systems/:code`, `/atlas/regions/:code`,
  `/atlas/structures/:id` (ficha completa) y `/atlas/search?q=`. Todas públicas (ADR 0016).
- **Enlace profundo** `/viewer/:assetId?estructura=<uuid>` (parámetro en español, como
  `?calidad=`): al cargarse el modelo, el visor selecciona y encuadra la estructura; si no está
  en ese modelo, lo avisa. «Ver en el modelo 3D» de la ficha usa
  `GET /structures/{id}/assets/` para saber en qué modelos aparece.
- **Buscador global** en la barra superior: combobox con lista de sugerencias según el patrón
  de WAI-ARIA 1.2 (flechas, Intro, Escape y `aria-activedescendant`), espera de 250 ms tras la
  última tecla, mínimo 2 caracteres y 8 sugerencias; Intro sin opción activa abre la página de
  resultados, paginada y con filtro por tipo. Usa el filtro `search` que ya existía (nombres y
  sinónimos en los tres idiomas, sin tildes), al que se añaden la tolerancia a erratas y el
  orden por relevancia que preveía la Fase 2, sobre el mismo índice de trigramas
  ([DATABASE](../DATABASE.md#búsqueda)).
- **Navegación jerárquica:** migas de pan por la región principal de la estructura; las fichas
  enlazan con sus sistemas y regiones, y las estructuras relacionadas con sus fichas.
- **API (contrato 1.3.0, compatible):** `total_structure_count` en las regiones (con sus
  subregiones y sin repetir) y `?region=` de los activos 3D con subregiones, como ya hacía el
  listado de estructuras.
- Las páginas del atlas van en el paquete principal (no usan Three.js); el visor sigue
  cargándose aparte.

## Justificación

Cada ficha tiene una dirección que se puede compartir y abrir desde la búsqueda, las páginas
de lectura son rápidas en móvil y el visor solo se descarga cuando se abre. El enlace profundo
une ambos mundos sin estado compartido entre páginas.

## Consecuencias

- El enlace profundo es de ida: seleccionar otra estructura en el visor no cambia la
  dirección. Compartir el estado completo del visor (selección, capas, cámara) queda como
  **propuesta** para una fase posterior.
- La relevancia y la tolerancia a erratas usan parámetros iniciales (4 letras, umbral 0,6) que
  habrá que revisar con contenido real; un motor de búsqueda externo solo se planteará si las
  mediciones lo justifican.
- Una categoría sin contenido publicado se muestra sin enlace y con «Sin contenido publicado»:
  que exista no implica cobertura anatómica.
