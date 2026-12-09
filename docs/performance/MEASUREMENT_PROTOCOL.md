# Protocolo de medición del rendimiento del visor 3D

La sección 18 del documento maestro prohíbe fijar objetivos de FPS sin medirlos y exige
pruebas en dispositivos reales. Este protocolo define **cómo** medir, de forma reproducible,
para calibrar los perfiles gráficos y la calidad adaptativa (ADR
[0021](../decisions/0021-pintado-bajo-demanda-calidad-adaptativa-y-metricas.md)).

> **Estado:** protocolo definido e instrumentación implementada (Fase 3). Faltan los
> dispositivos de referencia y las mediciones. Los valores actuales de los perfiles y de la
> calidad adaptativa son **provisionales**.

## Qué se registra

| Métrica (sección 18)          | Dónde se obtiene                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------ |
| FPS                           | Medición de 10 s (media, percentil 95 y peor fotograma) y FPS en tramos de actividad |
| Tiempo de carga               | Duración de cada descarga y análisis de un archivo (`loads[].durationMs`)            |
| Uso de memoria                | Geometría decodificada (estimación) y memoria de JavaScript (solo Chromium)          |
| Peso de archivos              | Bytes descargados por archivo y en total (los servidos desde caché no cuentan)       |
| Tiempo de respuesta de la API | Manifiesto del activo (`apiTimesMs`)                                                 |
| Errores de renderizado        | Errores de shader, pérdidas del contexto WebGL y errores de carga                    |

Todo se exporta con **Rendimiento → Exportar las métricas (JSON)**, junto con los datos del
dispositivo: agente de usuario, densidad de píxeles, pantalla, ventana, núcleos, memoria
declarada, puntero táctil y GPU según WebGL (si el navegador la expone).

## Perfiles de referencia y objetivos

Decididos por el responsable del proyecto el 9-12-2026
([ADR 0027](../decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md)):

| Perfil                | Hardware                                         | Objetivo inicial    |
| --------------------- | ------------------------------------------------ | ------------------- |
| Mínimo                | 8 GB de RAM, gráficos integrados, pantalla 1080p | 30 FPS              |
| Recomendado           | 16 GB de RAM, GPU dedicada de gama media         | 60 FPS              |
| Alto                  | 32 GB de RAM, GPU dedicada de gama alta          | Sin objetivo fijado |
| Android de gama media | Por concretar                                    | Sin objetivo fijado |

Los objetivos están sujetos a mediciones reproducibles con este protocolo. Siguen **por
definir**:

- los equipos concretos de cada perfil (o equivalentes);
- el procesador, el sistema operativo y el navegador de cada perfil;
- la resolución de los perfiles recomendado y alto;
- los objetivos del perfil alto y de Android.

**Criterio de cumplimiento propuesto, pendiente de confirmar:** la mediana de tres mediciones
de 10 s alcanza el objetivo con la calidad que el visor elige por defecto en ese equipo.
También se registran las otras calidades.

## Procedimiento

1. **Preparación:** batería por encima del 50 % y sin modo de ahorro (salvo si se mide ese
   caso), sin otras pestañas ni aplicaciones, brillo fijo y un navegador actualizado (anotar la
   versión). La red, en la configuración que se quiera evaluar (wifi de la universidad, 4G...).
2. **Caché vacía** para medir la primera carga: ventana privada o caché del sitio borrada.
3. Abrir el activo con el perfil fijado en la URL, una vez por perfil:
   `/viewer/<id>?calidad=baja`, `?calidad=media` y `?calidad=alta`.
4. Esperar a que desaparezca «Mejorando el nivel de detalle…» y no tocar la pantalla.
5. **Rendimiento → Medir el rendimiento (10 s).** Repetir tres veces y quedarse con la mediana.
6. **Exportar las métricas (JSON)** y guardar el archivo con el nombre
   `AAAA-MM-DD_<dispositivo>_<perfil>.json`.
7. Repetir con la caché llena (recargar la página) para medir la carga desde caché.
8. Anotar las observaciones cualitativas: calor, tirones al girar, legibilidad de las
   etiquetas y facilidad de selección con el dedo.

## Análisis

- Con las medianas por dispositivo y perfil, el equipo decide:
  - qué perfil inicial corresponde a cada clase de dispositivo (`detectQuality`);
  - el umbral y el número de ventanas de la calidad adaptativa;
  - el tamaño máximo razonable de cada nivel de detalle para los modelos reales.
- Las decisiones se documentan en un ADR nuevo que sustituya los valores provisionales del
  ADR 0021, con las mediciones como anexo, y se comprueba si se alcanzan los objetivos del
  ADR 0027.

## Qué no sirve para calibrar

- Las cifras de CI y de cualquier entorno con WebGL por software (SwiftShader): miden la CPU
  del servidor, no la GPU de un dispositivo.
- Las mediciones con el modelo ficticio sirven para validar el protocolo, pero los modelos
  reales tendrán otra complejidad y habrá que repetirlas.
