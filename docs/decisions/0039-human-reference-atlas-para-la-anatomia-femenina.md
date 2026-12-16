# 0039. Human Reference Atlas para la anatomía femenina

- Estado: Aceptada (decisión del responsable del proyecto del 16-12-2026)
- Fecha: 2026-12-16

## Problema

Los tres cuerpos del proyecto son masculinos: BodyParts3D 4.0 (ADR 0037) y Z-Anatomy (ADR 0038,
construido sobre BodyParts3D) no tienen aparato reproductor femenino ni mama. El responsable pidió
el 16-12-2026: «agrega la anatomía femenina con el Human Reference Atlas».

El Human Reference Atlas (HRA) del programa HuBMAP (NIH) publica el conjunto «3D Reference Organ
Set for United, Female»: los órganos de referencia de la mujer del Visible Human Dataset (NLM)
reunidos en un cuerpo, con un crosswalk que identifica cada malla con un término de Uberon o un
concepto de FMA. Verificado de primera mano el 16-12-2026 en su ficha de datos enlazados (JSON-LD)
y en `graph.json`: versión v1.10 (10-12-2026), autoras Kristen Browne y Heidi Schlehlein, DOI
10.48539/HBM637.DWBM.744, licencia **CC BY 4.0**.

## Alternativas

1. **El conjunto entero como un cuerpo propio, «Cuerpo femenino (Human Reference Atlas)»**
   (elegida): el aparato reproductor y la mama en su sitio, dentro de un cuerpo femenino real.
2. Solo los órganos femeninos, sueltos: sin el resto del cuerpo, no se ven en su contexto.
3. Encajar los órganos del HRA en los cuerpos masculinos: otra persona y otra escala; no
   coincidirían, como ya pasó entre Z-Anatomy y BodyParts3D (ADR 0038).

## Decisión

- **Modelo propio**, con las 956 mallas del conjunto menos lo que no es anatomía de este cuerpo:
  la placenta a término (un modelo esculpido que el conjunto coloca fuera del cuerpo, por delante
  del abdomen), el nódulo linfático (elaborado con datos de ratón, según su ficha) y los 14 puntos
  y superficies de referencia del registro espacial. Quedan 927 mallas: 832 mapeadas a 523
  estructuras y 95 de contexto.
- **Identificación, por este orden** (`apps/anatomy/hra/inventory.py`): el crosswalk del HRA (FMA
  directamente, o el término de Uberon y su referencia cruzada a FMA en la copia de Uberon
  v20261105 que publica el propio HRA, también CC BY 4.0); la etiqueta del crosswalk o de Uberon
  igual a una etiqueta o un sinónimo de FMA 5.1.0; y, sin fila en el crosswalk, el nombre del nodo,
  el homólogo del otro lado o el grupo cuyo nombre lleva delante. Cuatro estructuras sin concepto
  en FMA se identifican por su término de Uberon (identificador «otro»).
- **Seis correcciones explícitas del crosswalk**, comprobadas con el nombre, la etiqueta y la
  posición: dos venas dadas como arterias (rectal superior, mesentérica inferior), las venas
  pulmonares inferiores con los lados cambiados, la arteria descendente anterior del corazón dada
  como una rama de la arteria pulmonar izquierda y la parte superior del duodeno dada como el
  duodeno entero. Si el crosswalk cambia, la curación se detiene para revisarlas.
- **Sin identidad inventada:** la malla que nada identifica se queda como **contexto** (se ve,
  pero no se selecciona ni tiene ficha): 82 regiones profundas del cerebro de Allen, segmentos del
  hígado, los cuernos uterinos y la unión cervicovaginal, entre otras. También una malla cuyo
  nombre dice «ostio abdominal de la tuba uterina» pero que está dentro del útero.
- **El lado, por la posición** (+X es la izquierda del sujeto): el cerebro de Allen está reflejado
  (sus nodos «_L» quedan a la derecha del sujeto) y los ligamentos redondos del útero tienen los
  nombres cruzados. Las dos mitades de una estructura impar son una sola estructura sin lado.
- **Reutilización:** 208 estructuras ya existían (BodyParts3D y Z-Anatomy) y reciben un modelo
  más; si la clase con lado ya es una estructura del proyecto («Left coronary artery»), se usa tal
  cual (ADR 0015). Las 315 nuevas se curan con las reglas del cuerpo (ADR 0037), con dos grupos
  nuevos: aparato reproductor femenino y mama (sistemas tegumentario y reproductor femenino).
- **Nombres:** inglés de FMA (o Uberon); español de la TA2 de Z-Anatomy (136) o propuesto por el
  proyecto (179, pendientes de revisión); sin latín ni códigos de TA2 (PRV-0003).
- **Geometría** (`tools/asset-pipeline`, `generate:hra`): en coordenadas del mundo (los ejes del
  HRA ya son los del proyecto), sin colores por vértice ni texturas, con normales por vértice y
  tres niveles por un presupuesto de triángulos por superficie: 4,05 M, 1,33 M y 0,28 M triángulos
  (11,2 MB, 5,1 MB y 1,9 MB con Draco), frente a los 7,3 M del original.
- **Relaciones:** las de FMA 5.1.0 (ADR 0036) cubren las estructuras nuevas: 1366 entre 2046
  estructuras, entre ellas el origen y el territorio de la arteria uterina y la inervación de la
  vagina y el ovario.
- **Procedencia:** una ficha nueva (PRV-0006 en una base de datos nueva) en evaluación hasta que
  la aprueba un administrador del sistema; atribución visible en el visor: «"3D Reference Organ
  Set for United, Female" v1.10 - Kristen Browne y Heidi Schlehlein, Human Reference Atlas
  (HuBMAP, NIH) - https://doi.org/10.48539/HBM637.DWBM.744 - CC BY 4.0».

## Consecuencias

- El atlas tiene un cuerpo femenino real con su aparato reproductor y su mama seleccionables, con
  ficha, relaciones de FMA y revisión académica pendiente. CC BY 4.0 permite el uso comercial y la
  redistribución con atribución.
- La mama es un modelo esculpido (Heidi Schlehlein, con referencia a atlas de anatomía), no de
  imágenes de un espécimen; se dice en la procedencia y en la ficha del activo.
- Las regiones profundas del cerebro sin identificar quedan como contexto hasta identificarlas
  con la ontología del atlas de Allen (pendiente, sin bloquear).
- La placenta (anatomía del embarazo) no entra; si se quisiera, sería otro modelo con su propia
  decisión.
- El HRA puede publicar versiones nuevas: cada una se verifica y se registra como una versión
  nueva del activo (las sumas SHA-256 lo impiden de otro modo).
