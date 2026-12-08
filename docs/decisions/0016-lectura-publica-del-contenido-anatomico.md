# 0016. Lectura pública del contenido anatómico publicado

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El documento maestro garantiza que el contenido anatómico fundamental es gratuito y que el
estudiante puede aprender sin pagar. No precisa si un visitante sin cuenta puede
consultarlo.

## Alternativas

1. **Lectura solo con cuenta:** permite medir el uso, pero pone una barrera de entrada.
2. **Lectura pública** del contenido publicado; la cuenta, para progreso, evaluaciones y
   reportes.

## Decisión

- Los endpoints de lectura de `/api/v1/anatomy/` son públicos (`AllowAny`), con los límites
  de peticiones de los anónimos.
- Para reportar errores (`POST /api/v1/anatomy/reports/`) hace falta una cuenta y hay un
  límite propio (20 por hora).
- Solo se sirve contenido publicado (ADR 0012). Los datos ficticios de desarrollo llevan la
  marca `is_fictitious` y producción no permite publicarlos.

## Justificación

Es coherente con el principio de gratuidad, simplifica el visor y la futura aplicación
móvil, y no expone nada que no esté revisado.

## Consecuencias

- El contenido de pago (PLUS, Fase 9) necesitará sus propios permisos sin alterar la
  lectura pública de lo fundamental.
- La caché HTTP y la CDN podrán aplicarse a estas respuestas en la Fase 10.
