import type { Object3D } from 'three';

import type { ManifestFile } from '../types';

/** Convierte un GLB/glTF ya descargado en un objeto de Three.js. */
export interface GltfParser {
  parse(data: ArrayBuffer, resourcePath: string): Promise<Object3D>;
  dispose?(): void;
}

export type LoadErrorCode = 'missing-url' | 'http' | 'network' | 'integrity' | 'parse' | 'aborted';

export class LoadError extends Error {
  constructor(
    readonly code: LoadErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'LoadError';
  }
}

export interface LoadProgress {
  loaded: number;
  total: number | null;
}

export interface LoadedModel {
  scene: Object3D;
  bytes: number;
  durationMs: number;
  url: string;
  lod: string;
  fromCache: boolean;
}

export interface LoadOptions {
  onProgress?: (progress: LoadProgress) => void;
  signal?: AbortSignal;
}

export interface ModelLoaderOptions {
  parser: GltfParser;
  fetch?: typeof fetch;
  now?: () => number;
  /** SHA-256 en hexadecimal (por defecto, Web Crypto). */
  digest?: (data: ArrayBuffer) => Promise<string>;
}

async function sha256(data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * Descarga con progreso, verifica la integridad si el manifiesto trae la suma SHA-256 y
 * analiza el archivo. Un único recorrido: no se descarga dos veces para verificar.
 */
export class ModelLoader {
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly digest: (data: ArrayBuffer) => Promise<string>;

  constructor(private readonly options: ModelLoaderOptions) {
    this.fetchImpl = options.fetch ?? ((...args) => globalThis.fetch(...args));
    this.now = options.now ?? (() => performance.now());
    this.digest = options.digest ?? sha256;
  }

  async fetchBuffer(url: string, { onProgress, signal }: LoadOptions = {}): Promise<ArrayBuffer> {
    let response: Response;
    try {
      response = await this.fetchImpl(url, { signal: signal ?? null });
    } catch (error) {
      if (isAbort(error)) throw new LoadError('aborted', 'Carga cancelada.');
      throw new LoadError('network', `No se pudo descargar ${url}.`);
    }
    if (!response.ok) {
      throw new LoadError('http', `HTTP ${response.status} al descargar ${url}.`, response.status);
    }
    const total = Number(response.headers.get('content-length')) || null;
    if (!response.body) {
      const buffer = await response.arrayBuffer();
      onProgress?.({ loaded: buffer.byteLength, total });
      return buffer;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.({ loaded, total });
      }
    } catch (error) {
      if (isAbort(error)) throw new LoadError('aborted', 'Carga cancelada.');
      throw new LoadError('network', `La descarga de ${url} se interrumpió.`);
    }
    const bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes.buffer;
  }

  async verify(buffer: ArrayBuffer, expected: string | null | undefined): Promise<void> {
    if (!expected) return;
    const actual = await this.digest(buffer);
    if (actual.toLowerCase() !== expected.toLowerCase()) {
      throw new LoadError('integrity', 'El archivo no coincide con su suma SHA-256.');
    }
  }

  async load(file: ManifestFile, options: LoadOptions = {}): Promise<LoadedModel> {
    if (!file.url) throw new LoadError('missing-url', 'El archivo no tiene URL pública.');
    const start = this.now();
    const buffer = await this.fetchBuffer(file.url, options);
    await this.verify(buffer, file.checksum_sha256);
    let scene: Object3D;
    try {
      scene = await this.options.parser.parse(
        buffer,
        file.url.slice(0, file.url.lastIndexOf('/') + 1),
      );
    } catch {
      throw new LoadError('parse', 'El archivo no es un glTF válido.');
    }
    if ((scene as Partial<Object3D> | null)?.isObject3D !== true) {
      throw new LoadError('parse', 'El archivo no contiene una escena 3D.');
    }
    return {
      scene,
      bytes: buffer.byteLength,
      durationMs: this.now() - start,
      url: file.url,
      lod: file.lod,
      fromCache: false,
    };
  }

  dispose(): void {
    this.options.parser.dispose?.();
  }
}
