# 0024. Distribución del visor: ficha en columna, barra inferior y árbol anatómico

- Estado: Aceptada
- Fecha: 2026-12-09

## Problema

El diseño del visor del documento maestro reparte la interfaz en una barra superior (logo,
buscador, región actual y perfil), un panel izquierdo (sistemas, regiones, árbol anatómico y
capas), la zona central (modelo, controles, cámara y disección), un panel derecho (nombre,
descripción, origen, inserción, inervación, irrigación, función, relaciones, bibliografía y
aplicación clínica) y un panel inferior (navegación, vistas y herramientas rápidas), y pide no
sacrificar el espacio del modelo con paneles grandes. En la Fase 3 la ficha de la selección
se superponía al lienzo y podía tapar parte del modelo.

## Alternativas

1. **Mantener la ficha superpuesta** en todos los tamaños: no reduce el lienzo, pero tapa el
   modelo justo donde se suele hacer clic.
2. **Tres columnas fijas** (paneles, lienzo y ficha) desde tabletas: en pantallas medianas deja
   un lienzo demasiado estrecho.
3. **Por anchura:** apilado en móvil, ficha superpuesta en pantallas medianas y tres columnas en
   pantallas anchas, con la ficha solo cuando hay selección.

## Decisión

Opción 3:

- **Menos de 1024 px:** lienzo, ficha y paneles apilados.
- **De 1024 a 1279 px (lg):** paneles a la izquierda y ficha superpuesta a la derecha del
  lienzo (como en la Fase 3); la barra inferior se alinea a la izquierda para que la ficha no
  la tape.
- **Desde 1280 px (xl):** tres columnas; la ficha (22 rem) aparece al seleccionar y se va al
  quitar la selección.
- **Panel inferior:** barra de herramientas rápidas (acercar, alejar, encuadrar todo, encuadrar
  la selección y vistas anatómicas) apilada con la atribución de la licencia, para que nunca
  se solapen; en móvil se omite el selector de vistas, que sigue en «Herramientas». El núcleo
  añade `zoom(1 | -1)`, el mismo paso que las teclas + y −.
- **Región actual** en la tarjeta de estado del lienzo, con enlace a su página del atlas.
- **Árbol anatómico** en la pestaña «Estructuras» (vista Lista o Árbol): regiones del catálogo
  con las estructuras del modelo según su región principal, con botones desplegables
  (`aria-expanded`) en lugar del patrón `role="tree"`, que exige una navegación por teclado
  más compleja y peor conocida por los usuarios.
- **Ficha compacta** en el panel derecho (ADR 0022) con las secciones que tienen datos, enlace
  a la ficha completa y, en cada sección con estructuras del modelo, «Resaltar» solo sus
  relaciones. «Ver el recorrido en el modelo» (nervios y vasos) aísla la estructura con el
  resto translúcido.

## Justificación

En pantallas anchas la ficha deja de tapar el modelo sin quitarle espacio cuando no hay
selección; en medianas, una columna más dejaría un lienzo de menos de 400 px. Apilar la barra y
la licencia evita solapes con cualquier longitud de atribución.

## Consecuencias

- En xl el lienzo cambia de ancho al abrir o cerrar la ficha: la cámara conserva su distancia y
  el modelo puede verse algo distinto hasta que se vuelve a encuadrar. Las pruebas E2E
  encuadran de nuevo antes de hacer clic en coordenadas del modelo.
- En lg la ficha superpuesta puede seguir tapando parte del modelo; se puede cerrar con «Quitar
  la selección».
- El «Perfil» de la barra superior llegará con la pantalla de perfil (pantalla 18), en una fase
  posterior; hoy la barra muestra las acciones de cuenta.
