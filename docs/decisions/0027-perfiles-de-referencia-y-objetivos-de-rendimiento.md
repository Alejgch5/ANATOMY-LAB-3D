# 0027. Perfiles de hardware de referencia y objetivos iniciales de rendimiento

- Estado: Aceptada (decisión del responsable del proyecto; objetivos sujetos a mediciones
  reproducibles)
- Fecha: 2026-12-09

## Problema

El ADR 0021 no fijó objetivos de FPS porque no había mediciones ni dispositivos de referencia.
Sin ellos no se pueden calibrar los perfiles gráficos, la calidad adaptativa ni el tamaño de
los modelos reales.

## Decisión

Decidida por el responsable del proyecto el 9 de diciembre de 2026:

| Perfil de referencia | Hardware                                         | Objetivo inicial    |
| -------------------- | ------------------------------------------------ | ------------------- |
| Mínimo               | 8 GB de RAM, gráficos integrados, pantalla 1080p | 30 FPS              |
| Recomendado          | 16 GB de RAM, GPU dedicada de gama media         | 60 FPS              |
| Alto                 | 32 GB de RAM, GPU dedicada de gama alta          | Sin objetivo fijado |

Además, se incluyen **pruebas en Android de gama media**. Los objetivos están **sujetos a
mediciones reproducibles** con el
[protocolo de medición](../performance/MEASUREMENT_PROTOCOL.md).

Lo que la decisión no especifica sigue **por definir** y no se completa con supuestos:

- procesador, sistema operativo y navegador de cada perfil;
- resolución de los perfiles recomendado y alto;
- objetivo del perfil alto y de Android de gama media;
- modelos concretos de cada perfil.

## Justificación

Los perfiles concretan los «dispositivos de referencia» que pedía el protocolo. Los objetivos
dan un criterio de aceptación, pero el ADR 0021 sigue vigente en lo esencial: solo cuentan las
mediciones en dispositivos reales.

## Consecuencias

- El ADR 0021 queda complementado: sus parámetros de calidad adaptativa (bajar un nivel tras
  tres ventanas por debajo de 30 FPS) coinciden con el objetivo del perfil mínimo, pero se
  recalibrarán con las mediciones.
- **Propuesta de criterio de cumplimiento, pendiente de confirmar:** en cada perfil, la mediana
  de tres mediciones de 10 s («Medir el rendimiento») alcanza el objetivo con la calidad que el
  visor elige por defecto en ese equipo. También se registran las otras calidades.
- Las cifras de la CI o de WebGL por software (SwiftShader) no cuentan para los objetivos.
- Pendiente: elegir los equipos concretos (o equivalentes) de cada perfil y de Android de gama
  media, y hacer las mediciones con el modelo real, porque el ficticio no es representativo.
