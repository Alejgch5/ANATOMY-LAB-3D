# 0002. Django 5.2 LTS como versión del backend

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El documento maestro fija Django y DRF, no la versión. En diciembre de 2026 las ramas
publicadas son 5.2 (LTS, 5.2.20), 6.0 (6.0.11) y 6.1 (6.1.4), según PyPI.

## Alternativas

1. **Django 6.1:** lo más reciente, con soporte más corto y menos tiempo de prueba en el
   ecosistema.
2. **Django 6.0:** sin ventajas sobre 6.1 y con soporte aún más corto.
3. **Django 5.2 LTS:** soporte de seguridad prolongado (hasta abril de 2028 según el
   calendario de Django) y máxima compatibilidad de las dependencias.

## Decisión

Django `>=5.2.20,<5.3` con Python 3.13, DRF 3.18, djangorestframework-simplejwt 5.5,
drf-spectacular 0.30, django-filter, django-cors-headers y django-environ, fijados en
`requirements/*.txt`.

## Justificación

Una plataforma universitaria que crecerá durante varias fases necesita estabilidad: una LTS
reduce las actualizaciones mayores mientras se construye el producto. Todas las
dependencias del backend funcionan con 5.2 (55 pruebas en verde).

## Consecuencias

- Actualizar a la próxima LTS (6.2, prevista para abril de 2027) antes del fin de soporte de
  5.2, con su propio ADR.
- Vigilar los avisos de obsolescencia en la CI para facilitar el salto.
