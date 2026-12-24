# 0056. Edición estática de la web, sin servidor

- Estado: Aceptada
- Fecha: 2026-12-24

## Problema

El responsable pidió el 24-12-2026 «una publicación funcional de lo que tenemos», sin crear
cuentas: «hazlo tú y me pasas el enlace». La demostración pública ([ADR 0055](0055-demostracion-publica.md))
necesita un servidor, y alquilarlo exige crear una cuenta en un proveedor y pagarlo. Desde la
sesión no se puede crear ninguna cuenta en nombre del responsable.

## Alternativas

1. **Servidor (ADR 0055).** Es la plataforma completa, pero necesita una cuenta y un pago del
   responsable. Sigue disponible.
2. **GitHub Pages** en el repositorio, que es público. Es gratis, de verdad público y sin
   cuentas nuevas, pero hay que activar Pages y publicar desde una rama propia (`gh-pages`) o
   desde un flujo en `main`. El responsable lo autorizó el 24-12-2026, con la rama `gh-pages`:
   ahora sirve la edición estática (ver Decisión).
3. **Un túnel desde la CI o desde la sesión.** Es efímero (horas), contrario al uso previsto de
   GitHub Actions y frágil. Descartada.
4. **Django en el navegador (Pyodide).** Pesa decenas de MB y el backend usa PostgreSQL
   (trigramas, matrices). Descartada.
5. **La misma web, sin servidor**, en una página de claude.ai, donde el responsable ya tiene
   cuenta, y en GitHub Pages (alternativa 2). Elegida.

## Decisión

- **`manage.py export_static_edition --output <carpeta>`** escribe el contenido público con las
  **vistas reales** de la API (cliente de pruebas de Django en el mismo proceso): listados
  completos en su orden, fichas, relaciones, activos y manifiestos de cada estructura,
  actividades, bibliografía, catálogos y los errores 404 en español e inglés. Aparte guarda lo
  que el navegador necesita para filtrar como la base de datos (texto de búsqueda, sistemas,
  regiones, padres, letras del glosario…). Las fichas van en 64 grupos por UUID, siempre todos.
  Las URL de los modelos quedan relativas (`modelos/…`). Solo exporta lo que lee un visitante
  anónimo.
- **`vite build --mode static`** (`pnpm --filter @anatomy-lab/web build:static`) compila la
  misma web en `dist-static/` con rutas relativas, el enrutador por la parte `#` de la
  dirección y, junto a ella, los datos (`datos/`) y los modelos (`modelos/`). Al arrancar,
  `src/static-edition/install.ts` sustituye `fetch`: las peticiones GET a `/api/v1` las responde
  `api.ts` con los **mismos filtros, la misma paginación y los mismos errores** que el backend,
  y todo lo demás contesta `503` con el código `static_edition`.
- **La búsqueda** es un puerto de `pg_trgm` (`trigram.ts`: `word_similarity`, `similarity`, el
  operador `%>` con su umbral de 0,6, en float4) con la normalización del backend
  (`normalize.ts`).
- **La interfaz** dice qué funciona: una franja bajo la cabecera, la portada sin «Crear cuenta»
  ni «Iniciar sesión», las rutas de cuenta, progreso, cursos y pagos con una página «Esta
  función necesita el servidor» y `/status` con la fecha y el contenido de la copia.
- **El visor** usa el decodificador de Draco en JavaScript si la página no puede compilar
  WebAssembly (una CSP sin `'wasm-unsafe-eval'`). En la edición estática, un modelo que no llega
  muestra por qué.
- **Publicación:**
  - **GitHub Pages**, <https://alejgch5.github.io/ANATOMY-LAB-3D/>, desde la rama `gh-pages`.
    `infrastructure/static-edition/publish-gh-pages.sh` hace en ella un commit con
    `dist-static/` y `.nojekyll` sin tocar la rama de trabajo. GitHub activó Pages al recibir esa
    rama: la API de Pages no está disponible desde la sesión.
  - Una página de claude.ai del responsable, privada hasta que la comparta.

## Justificación

- No necesita servidor, cuentas nuevas ni pagos, y el enlace existe hoy.
- Enseña la web real, no una maqueta: los datos son respuestas de la API y la lógica que los
  sirve está portada y comprobada contra el backend.
- El build normal no cambia: `main.tsx` compara la variable del build directamente y la API
  estática no entra en su paquete (se comprobó en `dist/`).

## Consecuencias

- **Funciona sin servidor:** atlas, buscador con erratas, fichas y relaciones, visor 3D con los
  cinco modelos, actividades de aprendizaje (lectura y reproductor), biblioteca y los catálogos
  de evaluaciones y planes.
- **No funciona:** cuentas, progreso, cursos, intentos de evaluación, pagos y reportes de
  errores. Son la plataforma completa (ADR 0055 o producción).
- **En claude.ai, los `.glb` se sirven como descargas.** El responsable, sus compañeros de
  organización y quien invite como comentarista o editor los reciben. **Con un enlace público, no:**
  esos visitantes ven todo menos los modelos 3D, con un aviso que lo explica. Por eso, el enlace
  para enseñarla al público es el de GitHub Pages, que lo sirve todo.
- **Es una copia.** Para actualizarla hay que exportar, compilar y volver a subirla (en GitHub
  Pages, con el script) ([DEMO](../DEMO.md#edición-estática-sin-servidor)).
- **Hay que mantenerla:** si cambia un filtro, un orden o una paginación del backend, hay que
  cambiar `src/static-edition/api.ts`. Las pruebas del exportador comparan cada archivo con la
  vista real.
- **Privacidad y seguridad:** solo contenido público (una prueba exige que ningún archivo
  exportado contenga «@») y ningún secreto (gitleaks sobre la carpeta publicada, 133 MB, sin
  hallazgos).

## Verificación (24-12-2026)

- Paridad de la búsqueda con el backend real en **724 consultas** generadas a partir de los datos
  (nombres, prefijos, erratas, varias palabras, códigos, tildes): **723 idénticas** en recuento,
  identificadores y orden. La restante solo difiere entre estructuras con el mismo nombre, que
  PostgreSQL tampoco ordena. Glosario, 9 de 9.
- La web en un **iframe aislado** de otro origen (sin almacenamiento ni cookies) y con una CSP
  como la de claude.ai: 12 de 12 pasos (portada, atlas, buscador con errata, ficha del fémur,
  esqueleto y cuerpo humano en el visor, aprendizaje, glosario, evaluaciones, planes, páginas de
  cuenta y estado), **con y sin WebAssembly**.
- En el visor real de claude.ai (simulando un público externo): la portada, la navegación, el
  atlas con «Sistema muscular» y sus 392 estructuras, y el aviso del visor cuando el modelo no
  llega.
- Pruebas: 51 de la edición estática en la web, 7 del exportador en el backend y 2 del
  decodificador de Draco en `viewer-core`.
