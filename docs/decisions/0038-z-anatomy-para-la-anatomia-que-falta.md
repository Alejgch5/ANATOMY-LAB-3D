# 0038. Z-Anatomy para la anatomía que BodyParts3D no tiene (uso académico)

- Estado: Aceptada (decisión del responsable del proyecto del 15-12-2026)
- Fecha: 2026-12-15

## Problema

BodyParts3D 4.0 (ADR 0037) no tiene casi ningún nervio periférico, la anatomía femenina ni
algunos músculos (por ejemplo, el dorsal ancho, el recto del abdomen, el masetero o el temporal).
El responsable pidió cubrir ahora esa anatomía. Z-Anatomy, autorizado el 13-12-2026 «respetando
sus licencias» (ADR 0026), tiene esos músculos y unos 258 objetos de nervios periféricos, pero no
anatomía femenina.

Al verificarlo el 15-12-2026 ([registro de procedencia](../licensing/PROVENANCE_REGISTER.md),
PRV-0001), su licencia de referencia (Z-LICENSE) resultó más exigente de lo previsto:

- lo publicado antes de 2027 es CC BY-SA 4.0 y lo publicado desde 2027, CC BY-NC-SA 4.0;
- según el licenciante, integrar el modelo en una aplicación obliga a compartir el modelo
  modificado y el código de la aplicación.

## Alternativas

1. **Incorporarlo para uso académico, respetando su licencia** (elegida).
2. Pedir a Z-Anatomy otras condiciones antes de usarlo: retrasa la anatomía que falta.
3. Descartarlo: sin otra fuente verificable, los nervios periféricos seguirían sin modelo 3D.

## Decisión

Decisión literal del responsable del proyecto (15-12-2026): «agrégala igual no vamos hacer
distribucion comercial ahora es meramente academico lo que necesito es ya la anatomia».

- Se usa solo la revisión publicada antes de 2027, con licencia CC BY-SA 4.0: commit
  `9a4ec0a5c449c1594404eb8cf37634cb29e43379` del repositorio oficial (14-12-2026), cuyo modelo
  (`Startup.blend`) es del 2-5-2023. Nada publicado por Z-Anatomy desde 2027 (CC BY-NC-SA 4.0) se
  incorpora sin una decisión nueva.
- Solo lo que BodyParts3D 4.0 no tiene, sin los componentes no comerciales («Anatomy of the Inner
  Ear», «Kidney») ni los que no declaran licencia («Brainder», «White matter»).
- Los modelos derivados se distribuyen con CC BY-SA 4.0 y la atribución que exige Z-LICENSE
  («"Z-Anatomy" – CC-BY-SA 4.0» y «"BodyParts3D" – The Database Center for Life Science –
  CC-BY 4.0»), visible en el visor.
- Uso académico: no hay distribución comercial (decisión del responsable).

## Justificación

El responsable antepone tener la anatomía completa para el uso académico actual; la licencia
permite ese uso siempre que se cumplan sus condiciones, que se documentan aquí para no perderlas
de vista antes de distribuir o comercializar la aplicación.

## Consecuencias

- **Antes de distribuir la aplicación con estos modelos** (a usuarios reales): publicar los
  modelos modificados con CC BY-SA 4.0 y, según la interpretación del licenciante, el código de
  la aplicación; conviene una revisión legal de esa interpretación.
- **Antes de cualquier uso comercial** (plan PLUS, Fase 9): revisión legal o retirar los modelos
  de Z-Anatomy. CC BY-SA 4.0 prohíbe las medidas tecnológicas (DRM) que impidan ejercer sus
  derechos, también en las descargas sin conexión (Fase 7).
- El contenido derivado queda pendiente de revisión académica (ADR 0032), como el resto de la
  anatomía real.
- La anatomía femenina sigue sin fuente: Z-Anatomy no la tiene.
