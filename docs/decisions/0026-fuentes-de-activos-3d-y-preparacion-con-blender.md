# 0026. Fuentes iniciales de activos 3D, preparación con Blender y ficha obligatoria por activo

- Estado: Aceptada (decisión del responsable del proyecto; fuentes en evaluación, nada
  incorporado)
- Fecha: 2026-12-09

## Problema

El visor solo muestra un modelo geométrico ficticio. Para sustituirlo hacen falta modelos
anatómicos con una procedencia y una licencia que permitan usarlos en un producto freemium,
sin asumir que lo gratuito permite el uso comercial (sección 14 del documento maestro).

## Decisión

Decidida por el responsable del proyecto el 9 de diciembre de 2026:

1. **Fuentes iniciales:** investigar [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy)
   y BodyParts3D.
2. **Herramienta:** Blender para preparar y optimizar los modelos. Después, la cadena del
   proyecto (`tools/asset-pipeline`, glTF Transform) aplica los niveles de detalle, la
   compresión y las sumas de verificación.
3. **Ficha obligatoria por activo:** autor, fuente, licencia, atribución, modificaciones y
   permisos de redistribución, además de los pasos de la sección 14.
4. **No se incorporan activos con licencia desconocida.**

## Verificación en el sistema

- El registro de procedencia (`ProvenanceRecord`) tiene el campo **redistribución** (sí, no o
  por verificar).
- Para aprobar un material hay que determinarlo y describir las **modificaciones** (o indicar
  que no las hay). Ya eran obligatorios el autor, la fuente, la licencia con enlace, la
  atribución, el uso comercial, la obligación de compartir igual y la versión o fecha.
- Un activo solo se aprueba si su material está aprobado y permite el **uso comercial** y la
  **redistribución**. Las pruebas del backend lo cubren.

## Resultado de la investigación (9 de diciembre de 2026)

**Z-Anatomy** (README y `License.txt` del repositorio oficial
[Models-of-human-anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy/blob/master/License.txt);
`Z-Anatomy/The-blend` redirige a ese repositorio):

- «All the code and content shared by 'Z-Anatomy' is under Creative Commons
  Attribution-ShareAlike 4.0 International License». Exige distribuir las obras derivadas con la
  misma licencia y atribuir como indica.
- Atribución exigida: «BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan»
  y «Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0».
- **Componentes con otra licencia**, según el mismo archivo:
  - «Anatomy of the Inner Ear» (University of Dundee), CC BY-NC-SA 4.0: no comercial,
    **excluido**;
  - «Kidney» (Lissie Cowley), CC BY-NC 4.0: no comercial, **excluido**;
  - «Brainder» y «White matter» (University of Washington): sin licencia declarada,
    **excluidos**;
  - «Cranial Nerves and Foramina» (University of Dundee, CAHID): CC BY 4.0;
  - definiciones de Wikipedia: CC BY-SA 3.0. No se prevé usarlas.
- No hay versiones publicadas: hay que fijar la revisión exacta del repositorio al descargar.

**BodyParts3D:** la fuente oficial (`dbarchive.biosciencedbc.jp`) **no es accesible desde el
entorno de desarrollo** (el proxy rechaza el dominio), así que su licencia **no está verificada
de primera mano**. Hay estos indicios:

- según el resumen de un buscador, la página de licencia vigente declara CC BY 4.0 y se
  actualizó el 27-02-2025;
- los README archivados de 2010-2011 declaran CC BY-SA 2.1 Japón;
- Z-Anatomy atribuye BodyParts3D como CC BY-SA 2.1 Japón.

No consta desde qué versión rige cada licencia. Una persona debe consultar
<https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html> y registrar lo que diga.

**Blender:** según [blender.org](https://www.blender.org/about/license/), la GPL se aplica al
programa y no a lo que se crea con él. Los modelos preparados en Blender siguen sujetos a la
licencia de su fuente (por ejemplo, CC BY-SA 4.0).

El registro de procedencia (PRV-0001 y PRV-0002) recoge este resultado; ambas fuentes siguen
**en evaluación**.

## Consecuencias

- **Pendiente de revisión legal antes de incorporar nada:**
  - con CC BY-SA 4.0 ([texto de la licencia](https://creativecommons.org/licenses/by-sa/4.0/)),
    los modelos adaptados se distribuirían con esa misma licencia, y cualquiera podría
    reutilizarlos;
  - hay que evaluar qué supone para el modelo freemium y si afecta a algo más que a los propios
    modelos.
- Siguientes pasos:
  1. verificar la licencia vigente de BodyParts3D y a qué versión se aplica;
  2. elegir los archivos de Z-Anatomy, sin los componentes excluidos;
  3. documentar la preparación en Blender (versión, operaciones y nombres de nodo del
     manifiesto) como modificaciones del registro;
  4. aprobar la procedencia;
  5. pasar la revisión académica del mapeo de nodos (ADR 0025).
- Con la obligación de compartir igual, la ficha registra dónde se publican las adaptaciones
  (paso 6 de la ficha de incorporación).

## Actualización del 13-12-2026

BodyParts3D quedó verificada de primera mano (Release 4.0, CC BY 4.0, atribución y sumas
SHA-256) y el responsable autorizó su uso con atribución. El esqueleto es el primer activo real:
ver [ADR 0033](0033-esqueleto-real-de-bodyparts3d.md). Z-Anatomy y los modelos propios con
Blender también están autorizados, respetando sus licencias.

## Actualización del 15-12-2026

Al ir a incorporar la anatomía que BodyParts3D no tiene, se comprobó que `License.txt` de
Z-Anatomy remite ahora a un documento de referencia (Z-LICENSE). Según ese documento, lo publicado
antes de 2027 es CC BY-SA 4.0 y lo publicado desde 2027, CC BY-NC-SA 4.0, y el licenciante
entiende que integrar el modelo en una aplicación obliga a compartir el modelo modificado y el
código de la aplicación. Como eso va más allá de lo autorizado el 13-12-2026, la incorporación de
Z-Anatomy se detiene a la espera del responsable (detalle y citas en el
[registro de procedencia](../licensing/PROVENANCE_REGISTER.md)).
