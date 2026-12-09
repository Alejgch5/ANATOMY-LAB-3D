# 0021. Pintado bajo demanda, calidad adaptativa y métricas sin objetivos de FPS

- Estado: Aceptada (parámetros pendientes de calibrar en dispositivos reales; los objetivos
  iniciales de FPS los fija el [ADR 0027](0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md))
- Fecha: 2026-12-08

## Problema

La sección 8.6 pide calidad gráfica adaptable y optimización móvil, y la sección 18 pide
perfiles LOW, MEDIUM y HIGH y registrar FPS, tiempo de carga, memoria, peso de archivos,
tiempo de respuesta de la API y errores de renderizado, sin fijar objetivos de FPS que no se
hayan medido.

## Alternativas

1. **Pintar en continuo** y adaptar la calidad con el `PerformanceMonitor` de Drei: es sencillo,
   pero consume GPU y batería aunque el modelo esté quieto.
2. **Pintar bajo demanda** y medir solo los tramos de actividad, con una calidad adaptativa
   propia y probada en el núcleo.
3. **Sin calidad adaptativa:** solo perfiles manuales.

## Decisión

- El lienzo pinta bajo demanda (`frameloop="demand"`): el núcleo emite `invalidate` cuando
  cambia algo visible y los controles avisan al mover la cámara.
- Los FPS se calculan en ventanas de un segundo de actividad continua (sin pausas de más de
  250 ms). La calidad adaptativa baja un nivel tras 3 ventanas seguidas por debajo de 30 FPS y
  nunca sube sola. Esos valores son **parámetros iniciales, no objetivos**.
- Medición reproducible: «Medir el rendimiento» gira el modelo 360° durante 10 s pintando sin
  pausa y resume la media, el percentil 95 y el peor fotograma. Las métricas se exportan en JSON
  con los datos del dispositivo para el [protocolo de medición](../performance/MEASUREMENT_PROTOCOL.md).

## Justificación

En una aplicación de estudio el modelo pasa mucho tiempo quieto mientras se lee el panel:
pintar en continuo gasta batería sin ningún beneficio. El `PerformanceMonitor` de Drei
interpreta el reposo como lentitud con el pintado bajo demanda. Una lógica propia en el núcleo
se prueba con relojes simulados.

## Consecuencias

- En reposo el panel muestra «en reposo» en lugar de FPS.
- Los umbrales y los perfiles se revisarán con las mediciones del protocolo; hasta entonces se
  documentan como provisionales.
- Las cifras obtenidas en CI o con WebGL por software (SwiftShader) no son representativas y no
  sirven para fijar valores.
