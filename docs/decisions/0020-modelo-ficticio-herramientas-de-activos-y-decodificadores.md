# 0020. Modelo geométrico ficticio, herramientas de activos y decodificadores propios

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El visor necesita un modelo para desarrollarse y probarse, pero no hay modelos anatómicos
con procedencia y licencia aprobadas. Descargar uno de una plataforma comercial está
prohibido sin autorización, y el contenido de prueba nunca puede presentarse como validado.
Además, Draco y KTX2 necesitan decodificadores que hay que servir de algún modo.

## Alternativas

1. **Modelo descargado** con licencia «gratuita»: riesgo legal y se confundiría con contenido real.
2. **Modelo geométrico generado** por el propio proyecto, claramente ficticio.
3. Decodificadores **desde una CDN de terceros** frente a **servidos por la aplicación**.

## Decisión

- `tools/asset-pipeline` (`@anatomy-lab/asset-tools`) genera con Three.js y glTF Transform un
  modelo de primitivas en dos niveles: HIGH sin comprimir y LOW con menos segmentos y Draco. El
  GLB lleva la marca «FICTICIO» (copyright y `extras`), y el activo y sus estructuras, el prefijo
  [FICTICIO] y `is_fictitious`.
- El generador es determinista y escribe los metadatos (tamaño, SHA-256 y nodos mapeados) que
  usa `seed_fictitious_content`. Una prueba verifica que los GLB versionados coinciden con ellos
  y que regenerar produce los mismos bytes.
- Los GLB viven en `apps/web/dev-assets/` y el plugin de Vite los sirve en `/dev-assets/` solo
  en desarrollo y en `vite preview`. **No forman parte del build.** En desarrollo,
  `ANATOMY_ASSETS_BASE_URL` vale por defecto `/dev-assets`.
- Los decodificadores (Draco y Basis, Apache 2.0) se sirven desde `/decoders/` en el propio
  origen: el plugin los sirve en desarrollo y los copia al build con su aviso y su licencia.

## Justificación

Un modelo generado no tiene riesgo de licencia, ejercita las funciones del visor (capas,
lateralidad, contexto sin mapear, LOD y Draco) y nunca se confunde con anatomía. Servir los
decodificadores desde el propio origen evita una dependencia externa en tiempo de ejecución.
Además, las rutas que Three.js resuelve con `import.meta.url` no funcionan en desarrollo con
pnpm: Vite devuelve la página de la aplicación.

## Consecuencias

- La herramienta usa `sharp` (con `libvips`, LGPL-3.0) a través de glTF Transform. Solo se usa
  en desarrollo y no se distribuye ni en la web ni en el backend.
- El build elimina las copias duplicadas de los decodificadores que Three.js referencia por su
  cuenta. Cualquier cargador nuevo debe fijar la ruta `/decoders/`.
- Cuando haya modelos con licencia, la misma herramienta (`inspect`) sirve para rellenar los
  metadatos de `AssetFile` y revisar los nombres de nodo.
