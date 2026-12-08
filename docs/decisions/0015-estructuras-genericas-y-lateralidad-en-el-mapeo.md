# 0015. Estructuras genéricas y lateralidad en el mapeo de modelos 3D

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

Muchas estructuras son pares (izquierda y derecha). Las ontologías como la FMA distinguen
«húmero», «húmero izquierdo» y «húmero derecho». Para la enseñanza, la ficha suele ser
única, mientras que el modelo 3D tiene un nodo por lado. Además, los modelos deben poder
sustituirse sin romper el contenido (principio 5).

## Alternativas

1. Una estructura por lado: duplica fichas, nombres, relaciones y revisión.
2. **Estructura genérica** y lateralidad en el mapeo del nodo 3D.

## Decisión

- Las estructuras son genéricas; las relaciones se entienden del mismo lado.
- `asset_structure_map` relaciona cada nodo de un activo con su estructura y su lateralidad
  (izquierda, derecha, línea media o no aplica). Cada correspondencia tiene su propia
  verificación, que caduca si cambia el nodo, la estructura o el lado.
- El contenido nunca referencia nombres de nodos. El manifiesto del visor se genera desde
  la base de datos y solo incluye nodos verificados de estructuras publicadas.
- Un activo solo se aprueba si su registro de procedencia está aprobado y permite el uso
  comercial. Retirar la procedencia retira sus activos.

## Justificación

Evita duplicar el contenido revisado y mantiene el modelo 3D intercambiable: basta con
mapear los nodos del nuevo activo.

## Consecuencias

- Si el revisor necesitase fichas por lado (p. ej., asimetrías de órganos), se modelarán
  como estructuras distintas con jerarquía `IS_A` hacia la genérica.
- El visor (Fase 3) usará la lateralidad para seleccionar y etiquetar el lado correcto.
