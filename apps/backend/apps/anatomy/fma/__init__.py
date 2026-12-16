"""Foundational Model of Anatomy (FMA) como fuente de las relaciones anatómicas (ADR 0036).

- ``release``: la versión usada (5.1.0), su archivo, su suma SHA-256 y su licencia.
- ``owl``: lectura en flujo del archivo OWL oficial, siempre después de comprobar su suma.
- ``mapping``: de las clases de FMA (a menudo con lado) a las estructuras genéricas del
  proyecto, conservando las aserciones de FMA que respaldan cada relación.
"""
