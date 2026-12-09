# syntax=docker/dockerfile:1
# Imagen de desarrollo del frontend web (Vite) de ANATOMY LAB 3D.
# Contexto de construcción: raíz del repositorio (ver .dockerignore).

FROM node:24-alpine AS development
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /workspace
# Corepack instala la versión de pnpm fijada en package.json ("packageManager").
COPY package.json ./
RUN corepack enable && corepack install && pnpm config set store-dir /pnpm/store
EXPOSE 5173
CMD ["pnpm", "--filter", "@anatomy-lab/web", "dev", "--host", "0.0.0.0", "--port", "5173"]
