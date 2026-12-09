# 0001. Monorepositorio con pnpm y Node.js 24 LTS

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El documento maestro exige un monorepositorio con web, móvil, paquetes compartidos y un
backend Python. Hay que elegir el gestor de paquetes de JavaScript y la versión de Node.js.
En diciembre de 2026 la LTS activa es Node 26, que ya no incluye Corepack (su documentación
no tiene página de Corepack; la de Node 24 sí). Node 24 está en LTS de mantenimiento hasta
abril de 2028.

## Alternativas

1. **npm workspaces:** viene con Node, pero es menos estricto con las dependencias no
   declaradas y más lento en monorepositorios.
2. **Yarn (Berry):** potente, pero añade conceptos (PnP) que complican Expo y algunas
   herramientas.
3. **pnpm:** rápido, almacén compartido, estricto con las dependencias y con filtros por
   paquete.
4. Orquestadores encima (Turborepo, Nx): útiles con muchos paquetes; hoy añadirían
   complejidad sin beneficio medible.
5. **Node 26:** más reciente, pero obliga a instalar pnpm sin Corepack y es menos probado
   con el resto de herramientas del proyecto.
6. **Node 24:** incluye Corepack, que fija la versión exacta de pnpm desde `package.json`.

## Decisión

- Espacio de trabajo pnpm (`pnpm-workspace.yaml`: `apps/*`, `packages/*`, `tests/*`), sin
  orquestador. El backend Python queda fuera del grafo de pnpm.
- `packageManager: pnpm@10.34.9`, instalado por Corepack.
- Node 24 LTS en `.nvmrc`, en la imagen `node:24-alpine` y en la CI; `engines.node >= 22.22`.
- En Windows, Node se instala con fnm ([LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md)).

## Justificación

pnpm evita dependencias fantasma y acelera las instalaciones; Corepack garantiza que todo
el equipo, Docker y la CI usen la misma versión de pnpm. Node 24 tiene soporte hasta abril
de 2028, margen suficiente para las primeras fases.

## Consecuencias

- `winget install OpenJS.NodeJS.LTS` instala Node 26 y no sirve tal cual: la guía usa fnm.
- **Migración a Node 26 antes de abril de 2028:** instalar Corepack como paquete
  (`npm install -g corepack`) o adoptar la gestión de versiones propia de pnpm; actualizar
  `.nvmrc`, Dockerfile y CI; ejecutar la verificación completa. Registrarla en un ADR nuevo.
- Se reevaluará Turborepo o Nx si los tiempos de la CI crecen con los paquetes de las
  Fases 3 y 7.
