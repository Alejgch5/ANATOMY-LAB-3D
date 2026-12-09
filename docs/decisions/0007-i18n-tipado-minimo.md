# 0007. Internacionalización propia, mínima y tipada

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

La interfaz debe estar en español (principal) e inglés. El latín anatómico es terminología
de cada estructura, no un idioma de interfaz. Hay que elegir cómo gestionar los textos de la
web.

## Alternativas

1. **i18next / react-i18next:** completo (plurales, carga diferida, espacios de nombres),
   pero con dependencias y tipado de claves más laborioso.
2. **FormatJS (react-intl):** mensajes ICU potentes, pero más pesado.
3. **Lingui:** buena experiencia, pero requiere un paso de compilación.
4. **Solución propia mínima y tipada.**

## Decisión

- Catálogos en `apps/web/src/i18n/messages/es.ts` (define el tipo `Messages`) y `en.ts`
  (debe cumplir ese tipo).
- `t(clave, valores)` con claves tipadas e interpolación `{nombre}`.
- Idioma guardado en las preferencias, `<html lang>` sincronizado y `Accept-Language` en
  cada petición a la API.
- Fechas con `Intl.DateTimeFormat`.

## Justificación

Con dos idiomas y pocos textos, una solución de unas decenas de líneas da tipado completo
(una clave inexistente no compila; a `en.ts` no le puede faltar ninguna) sin dependencias.

## Consecuencias

- No hay pluralización ICU ni carga diferida. Si llegan más idiomas, plurales complejos o
  una plataforma de traducción externa, se migrará a i18next o FormatJS reutilizando las
  claves.
- El contenido anatómico multilingüe vive en la base de datos, no en estos catálogos.
- Se extraerá a un paquete compartido cuando lo necesite la app móvil (Fase 7).
