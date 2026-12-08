/**
 * Archivos del visor 3D que sirve la propia aplicación (sección 8 y docs/3D_ENGINE.md):
 *
 * - Decodificadores de Three.js (Draco para geometría y Basis para texturas KTX2): se
 *   sirven desde el mismo origen, sin CDN de terceros, en desarrollo y en el build.
 * - Modelos de desarrollo (apps/web/dev-assets, p. ej. el modelo geométrico FICTICIO):
 *   solo en el servidor de desarrollo y en `vite preview`; nunca se copian al build.
 */
import { createReadStream, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Plugin } from 'vite';

const require = createRequire(import.meta.url);

const CONTENT_TYPES: Record<string, string> = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
};

/** Decodificadores que necesitan DRACOLoader y KTX2Loader (rutas dentro de three). */
export const DECODER_FILES: Readonly<Record<'draco' | 'basis', readonly string[]>> = {
  draco: [
    'libs/draco/gltf/draco_decoder.js',
    'libs/draco/gltf/draco_decoder.wasm',
    'libs/draco/gltf/draco_wasm_wrapper.js',
  ],
  basis: ['libs/basis/basis_transcoder.js', 'libs/basis/basis_transcoder.wasm'],
};

/** Aviso y licencia (Apache 2.0) que acompañan a los decodificadores en el build. */
const NOTICES = ['THIRD_PARTY_NOTICES.txt', 'LICENSE-Apache-2.0.txt'];
// Sin new URL(…, import.meta.url): Vite reescribe ese patrón al transformar el módulo.
const LICENSES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'licenses');

/** URL pública (sin la base) → ruta en disco de cada decodificador. */
export function decoderSources(): Map<string, string> {
  const sources = new Map<string, string>();
  for (const [kind, files] of Object.entries(DECODER_FILES)) {
    for (const file of files) {
      const name = file.slice(file.lastIndexOf('/') + 1);
      sources.set(`decoders/${kind}/${name}`, require.resolve(`three/examples/jsm/${file}`));
    }
  }
  return sources;
}

/** ¿Es un decodificador que Three.js referencia por su cuenta (import.meta.url)? */
export function isThreeDecoder(originalFileName: string): boolean {
  return /three\/examples\/jsm\/libs\/(draco|basis)\//.test(originalFileName.replaceAll('\\', '/'));
}

type Middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void;

function sendFile(request: IncomingMessage, response: ServerResponse, path: string): void {
  const size = statSync(path).size;
  response.statusCode = 200;
  response.setHeader(
    'Content-Type',
    CONTENT_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
  );
  response.setHeader('Content-Length', String(size));
  response.setHeader('Cache-Control', 'no-cache');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(path).pipe(response);
}

function reject(response: ServerResponse, status: number): void {
  response.statusCode = status;
  response.end();
}

/** Sirve un directorio bajo un prefijo de URL, sin salir de él (evita «../»). */
export function serveDirectory(prefix: string, directory: string): Middleware {
  const root = resolve(directory);
  return (request, response, next) => {
    const pathname = (request.url ?? '').split('?')[0] ?? '';
    if (!pathname.startsWith(prefix)) {
      next();
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      reject(response, 405);
      return;
    }
    let relative: string;
    try {
      relative = decodeURIComponent(pathname.slice(prefix.length));
    } catch {
      reject(response, 400);
      return;
    }
    const path = resolve(root, relative);
    if (!path.startsWith(root + sep)) {
      reject(response, 403);
      return;
    }
    try {
      if (!statSync(path).isFile()) throw new Error('no es un archivo');
    } catch {
      // 404 explícito: sin él, el servidor devolvería index.html (ruta de la SPA).
      reject(response, 404);
      return;
    }
    sendFile(request, response, path);
  };
}

/** Sirve una lista cerrada de archivos (los decodificadores). */
export function serveFiles(prefix: string, sources: ReadonlyMap<string, string>): Middleware {
  return (request, response, next) => {
    const pathname = (request.url ?? '').split('?')[0] ?? '';
    const path = pathname.startsWith(prefix)
      ? sources.get(pathname.slice(prefix.length))
      : undefined;
    if (!path) {
      next();
      return;
    }
    sendFile(request, response, path);
  };
}

export interface ViewerAssetsOptions {
  /** Carpeta de modelos de desarrollo (se sirve en /dev-assets/). */
  devAssetsDir: string;
}

export function viewerAssets({ devAssetsDir }: ViewerAssetsOptions): Plugin {
  const decoders = decoderSources();
  let base = '/';
  return {
    name: 'anatomy-lab:viewer-assets',
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use(serveDirectory(`${base}dev-assets/`, devAssetsDir));
      server.middlewares.use(serveFiles(base, decoders));
    },
    configurePreviewServer(server) {
      // El build ya contiene los decodificadores; los modelos de desarrollo, no.
      server.middlewares.use(serveDirectory(`${base}dev-assets/`, devAssetsDir));
    },
    generateBundle(_options, bundle) {
      // DRACOLoader y KTX2Loader enlazan sus decodificadores con import.meta.url y el build
      // los copiaría con hash. El visor fija siempre la ruta /decoders/ (la única que
      // funciona también en desarrollo con pnpm), así que esas copias no se usan.
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type === 'asset' && output.originalFileNames.some(isThreeDecoder)) {
          delete bundle[fileName];
        }
      }
      for (const [fileName, path] of decoders) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
      }
      for (const notice of NOTICES) {
        const path = join(LICENSES_DIR, notice);
        this.emitFile({
          type: 'asset',
          fileName: `decoders/${notice}`,
          source: readFileSync(path),
        });
      }
    },
  };
}
