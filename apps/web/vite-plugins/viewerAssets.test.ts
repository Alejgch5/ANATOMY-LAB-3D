import { mkdtempSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { describe, expect, it, vi } from 'vitest';

import {
  decoderSources,
  isThreeDecoder,
  serveDirectory,
  serveFiles,
  viewerAssets,
} from './viewerAssets';

function request(url: string, method = 'GET') {
  return { url, method } as IncomingMessage;
}

function response() {
  const stream = new PassThrough();
  const headers: Record<string, string> = {};
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  const result = Object.assign(stream, {
    statusCode: 0,
    headers,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    body: () => Buffer.concat(chunks).toString(),
  });
  return result as unknown as ServerResponse & typeof result;
}

const finished = (res: PassThrough) => new Promise((resolve) => res.on('finish', resolve));

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'dev-assets-'));
  writeFileSync(join(directory, 'modelo.glb'), 'glTF');
  return directory;
}

describe('serveDirectory', () => {
  it('sirve los modelos de desarrollo con su tipo y tamaño', async () => {
    const middleware = serveDirectory('/dev-assets/', fixture());
    const res = response();
    middleware(request('/dev-assets/modelo.glb?v=1'), res, vi.fn());
    await finished(res);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('model/gltf-binary');
    expect(res.headers['content-length']).toBe('4');
    expect(res.body()).toBe('glTF');
  });

  it('responde a HEAD sin cuerpo y rechaza otros métodos', () => {
    const middleware = serveDirectory('/dev-assets/', fixture());
    const head = response();
    middleware(request('/dev-assets/modelo.glb', 'HEAD'), head, vi.fn());
    expect(head.statusCode).toBe(200);
    const post = response();
    middleware(request('/dev-assets/modelo.glb', 'POST'), post, vi.fn());
    expect(post.statusCode).toBe(405);
  });

  it('no sale de la carpeta, da 404 a lo que no existe y deja pasar otras rutas', () => {
    const middleware = serveDirectory('/dev-assets/', fixture());
    const traversal = response();
    middleware(request('/dev-assets/..%2F..%2Fetc%2Fpasswd'), traversal, vi.fn());
    expect(traversal.statusCode).toBe(403);
    const missing = response();
    middleware(request('/dev-assets/no-existe.glb'), missing, vi.fn());
    expect(missing.statusCode).toBe(404);
    const folder = response();
    middleware(request('/dev-assets/'), folder, vi.fn());
    expect(folder.statusCode).toBe(403);
    const malformed = response();
    middleware(request('/dev-assets/%E0%A4%A'), malformed, vi.fn());
    expect(malformed.statusCode).toBe(400);
    const next = vi.fn();
    middleware(request('/api/v1/health/'), response(), next);
    middleware({ method: 'GET' } as IncomingMessage, response(), next);
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('decodificadores', () => {
  it('reconoce las copias de Three.js en rutas de Unix y de Windows', () => {
    expect(isThreeDecoder('node_modules/three/examples/jsm/libs/draco/draco_decoder.wasm')).toBe(
      true,
    );
    expect(isThreeDecoder('C:\\repo\\three\\examples\\jsm\\libs\\basis\\x.js')).toBe(true);
    expect(isThreeDecoder('index.html')).toBe(false);
  });

  it('se resuelven dentro de three y se sirven solo los de la lista', async () => {
    const sources = decoderSources();
    expect([...sources.keys()].sort()).toEqual([
      'decoders/basis/basis_transcoder.js',
      'decoders/basis/basis_transcoder.wasm',
      'decoders/draco/draco_decoder.js',
      'decoders/draco/draco_decoder.wasm',
      'decoders/draco/draco_wasm_wrapper.js',
    ]);
    const middleware = serveFiles('/', sources);
    const res = response();
    middleware(request('/decoders/draco/draco_decoder.wasm'), res, vi.fn());
    await finished(res);
    expect(res.headers['content-type']).toBe('application/wasm');
    const next = vi.fn();
    middleware(request('/decoders/draco/otro.js'), response(), next);
    middleware(request('/otra/ruta'), response(), next);
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('el plugin emite los decodificadores en el build, sin duplicados ni modelos de desarrollo', () => {
    const plugin = viewerAssets({ devAssetsDir: fixture() });
    const emitFile = vi.fn<(file: { fileName: string }) => void>();
    const bundle: Record<string, { type: string; originalFileNames?: string[] }> = {
      'assets/draco_decoder-abc.wasm': {
        type: 'asset',
        originalFileNames: [
          '../../node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm',
        ],
      },
      'assets/basis_transcoder-def.js': {
        type: 'asset',
        originalFileNames: [
          '..\\node_modules\\three\\examples\\jsm\\libs\\basis\\basis_transcoder.js',
        ],
      },
      'assets/index-123.css': { type: 'asset', originalFileNames: ['index.html'] },
      'assets/index-456.js': { type: 'chunk' },
    };
    const generate = plugin.generateBundle as unknown as (
      this: { emitFile: typeof emitFile },
      options: unknown,
      output: typeof bundle,
    ) => void;
    generate.call({ emitFile }, {}, bundle);
    expect(Object.keys(bundle).sort()).toEqual(['assets/index-123.css', 'assets/index-456.js']);
    const names = emitFile.mock.calls.map(([file]) => file.fileName);
    expect(names).toHaveLength(7);
    expect(names).toContain('decoders/THIRD_PARTY_NOTICES.txt');
    expect(names).toContain('decoders/LICENSE-Apache-2.0.txt');
    expect(names.every((name) => name.startsWith('decoders/'))).toBe(true);
  });
});
