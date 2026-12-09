# 0013. Textos multilingües: columnas por idioma y tabla de nombres

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El contenido se muestra en español (principal) e inglés. La terminología añade el latín y
varios tipos de nombre (preferido, sinónimo, epónimo...) con su fuente.

## Alternativas

1. **Tablas de traducción por entidad:** normalizado, pero multiplica tablas y complica la
   edición.
2. **Un campo JSON por texto** (`{"es": ..., "en": ...}`): flexible, pero difícil de
   validar, buscar y editar en formularios.
3. **Columnas por idioma** (`description_es`, `description_en`) para los textos
   descriptivos, más una **tabla de nombres** para la terminología.

## Decisión

- Textos descriptivos: columnas `_es` y `_en`.
- Nombres: tabla `structure_names` con idioma (es, en, la), tipo y fuente terminológica.
  Hay como mucho un nombre preferido por idioma, y no se repite un nombre en el mismo
  idioma aunque cambien las mayúsculas.
- Para enviar a revisión se exigen el nombre preferido en español y en inglés y la
  descripción en español. El inglés de los demás textos es opcional.
- La API devuelve los textos en todos los idiomas y el cliente elige.

## Justificación

Con dos idiomas de interfaz es la opción más simple de validar, editar y consultar. La
terminología tiene más estructura (tipos, fuentes, latín) y por eso va en su propia tabla.

## Consecuencias

- Añadir un idioma de interfaz exige una migración (columnas nuevas).
- Los nombres latinos de los catálogos quedan vacíos hasta resolver la licencia de la
  terminología ([LICENSING](../LICENSING.md)).
