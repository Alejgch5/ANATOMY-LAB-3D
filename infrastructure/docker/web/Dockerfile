# syntax=docker/dockerfile:1
# Imágenes del frontend web de ANATOMY LAB 3D: desarrollo (Vite) y producción (Nginx).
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

# --- Producción (Fase 10, ADR 0052): build estático servido por Nginx sin privilegios. ---
FROM node:24-alpine AS build
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    CI=true
WORKDIR /workspace
# .pnpmfile.cjs forma parte del lockfile (pnpmfileChecksum).
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .pnpmfile.cjs ./
# Todos los manifiestos del espacio de trabajo: --frozen-lockfile comprueba el lockfile entero.
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY tests/e2e/package.json tests/e2e/
COPY tools/asset-pipeline/package.json tools/asset-pipeline/
COPY packages/ packages/
RUN corepack enable && corepack install \
    && pnpm install --frozen-lockfile --filter "@anatomy-lab/web..."
COPY tsconfig.base.json ./
COPY apps/web/ apps/web/
RUN pnpm --filter @anatomy-lab/web build \
    # Los mapas de código no se publican (revelarían el código fuente).
    && find apps/web/dist -name "*.map" -delete

FROM nginx:1.31-alpine AS production
# Variables de la plantilla de Nginx (envsubst al arrancar):
# - BACKEND_UPSTREAM: dónde está la API (host:puerto);
# - ASSETS_ORIGIN: origen de los modelos 3D (CDN) que admite la Content-Security-Policy.
ENV BACKEND_UPSTREAM=backend:8000 \
    ASSETS_ORIGIN="" \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY infrastructure/docker/web/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infrastructure/docker/web/nginx/templates/ /etc/nginx/templates/
COPY --from=build /workspace/apps/web/dist/ /usr/share/nginx/html/
# Sin privilegios: puerto 8080 y lo que escribe Nginx (configuración generada, temporales).
RUN rm -f /etc/nginx/conf.d/default.conf \
    && chown -R nginx:nginx /etc/nginx/conf.d /var/cache/nginx
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
