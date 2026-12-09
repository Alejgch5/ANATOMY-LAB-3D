import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { disposeObject, estimateMemory, ModelCache } from '../src/managers/ModelCache';
import { LoadError, type LoadedModel, ModelLoader } from '../src/managers/ModelLoader';
import { file, makeFetch, makeModel, makeParser } from './helpers';

const url = 'https://cdn.test/ficticio/modelo.glb';
// SHA-256 de «abc» (vector de prueba de FIPS 180-2).
const ABC_SHA256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

describe('ModelLoader', () => {
  it('descarga con progreso, verifica la suma SHA-256 y analiza', async () => {
    const { fetch } = makeFetch({ [url]: { bytes: new TextEncoder().encode('abc') } });
    const parser = makeParser();
    let clock = 0;
    const loader = new ModelLoader({ parser, fetch, now: () => (clock += 10) });
    const progress = vi.fn();
    const model = await loader.load(
      file('HIGH', { url, checksum_sha256: ABC_SHA256.toUpperCase() }),
      {
        onProgress: progress,
      },
    );
    expect(model).toMatchObject({ bytes: 3, url, lod: 'HIGH', fromCache: false, durationMs: 10 });
    expect(progress).toHaveBeenLastCalledWith({ loaded: 3, total: 3 });
    expect(parser.parse).toHaveBeenCalledWith(
      expect.any(ArrayBuffer),
      'https://cdn.test/ficticio/',
    );
  });

  it('usa fetch, reloj y Web Crypto del entorno por defecto', async () => {
    vi.stubGlobal('fetch', makeFetch({ [url]: { bytes: new TextEncoder().encode('abc') } }).fetch);
    try {
      const loader = new ModelLoader({ parser: makeParser() });
      const model = await loader.load(file('LOW', { url, checksum_sha256: ABC_SHA256 }));
      expect(model.durationMs).toBeGreaterThanOrEqual(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('distingue errores HTTP, de red, de integridad, de URL y de análisis', async () => {
    const parser = makeParser();
    const notFound = new ModelLoader({ parser, fetch: makeFetch({}).fetch });
    await expect(notFound.load(file('HIGH', { url }))).rejects.toMatchObject({
      code: 'http',
      status: 404,
    });
    const offline = new ModelLoader({
      parser,
      fetch: () => Promise.reject(new TypeError('sin red')),
    });
    await expect(offline.load(file('HIGH', { url }))).rejects.toMatchObject({ code: 'network' });
    const ok = new ModelLoader({ parser, fetch: makeFetch({ [url]: {} }).fetch });
    await expect(ok.load(file('HIGH', { url, checksum_sha256: 'ff' }))).rejects.toMatchObject({
      code: 'integrity',
    });
    await expect(ok.load(file('HIGH', { url: null }))).rejects.toMatchObject({
      code: 'missing-url',
    });
    parser.parse.mockRejectedValueOnce(new Error('GLB dañado'));
    const error: unknown = await ok.load(file('HIGH', { url })).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(LoadError);
    expect(error).toMatchObject({ code: 'parse', name: 'LoadError' });
  });

  it('se cancela con AbortSignal antes de la respuesta o durante la descarga', async () => {
    const { fetch } = makeFetch({ [url]: { hold: true } });
    const loader = new ModelLoader({ parser: makeParser(), fetch });
    const controller = new AbortController();
    const pending = loader.load(file('HIGH', { url }), { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
    const body = new ReadableStream<Uint8Array>({
      start(stream) {
        stream.enqueue(new Uint8Array(2));
        stream.error(new DOMException('Cancelada', 'AbortError'));
      },
    });
    const midway = new ModelLoader({
      parser: makeParser(),
      fetch: () => Promise.resolve(new Response(body)),
    });
    await expect(midway.fetchBuffer(url)).rejects.toMatchObject({ code: 'aborted' });
  });

  it('una descarga interrumpida es un error de red', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(stream) {
        stream.enqueue(new Uint8Array(2));
        stream.error(new TypeError('conexión reiniciada'));
      },
    });
    const loader = new ModelLoader({
      parser: makeParser(),
      fetch: () => Promise.resolve(new Response(body)),
    });
    await expect(loader.fetchBuffer(url)).rejects.toMatchObject({ code: 'network' });
  });

  it('admite respuestas sin flujo ni longitud y comparaciones sin distinguir mayúsculas', async () => {
    const response = {
      ok: true,
      status: 200,
      headers: new Headers(),
      body: null,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(5)),
    } as unknown as Response;
    const loader = new ModelLoader({
      parser: makeParser(),
      fetch: () => Promise.resolve(response),
      digest: () => Promise.resolve('aa'),
    });
    const progress = vi.fn();
    const buffer = await loader.fetchBuffer(url, { onProgress: progress });
    expect(buffer.byteLength).toBe(5);
    expect(progress).toHaveBeenCalledWith({ loaded: 5, total: null });
    await expect(loader.verify(buffer, 'AA')).resolves.toBeUndefined();
    await expect(loader.verify(buffer, null)).resolves.toBeUndefined();
  });

  it('libera el analizador', () => {
    const parser = makeParser();
    new ModelLoader({ parser }).dispose();
    expect(parser.dispose).toHaveBeenCalled();
    new ModelLoader({ parser: { parse: () => Promise.resolve(new Group()) } }).dispose();
  });
});

describe('ModelCache', () => {
  const entry = (key: string, scene: Group = makeModel()): LoadedModel => ({
    scene,
    bytes: 10,
    durationMs: 1,
    url: key,
    lod: 'HIGH',
    fromCache: false,
  });

  it('expulsa el menos usado y lo libera, salvo si está en la escena', () => {
    const cache = new ModelCache(2);
    const a = entry('a');
    const b = entry('b');
    const c = entry('c');
    const skin = a.scene.getObjectByName('skin_example') as Mesh;
    const disposeA = vi.spyOn(skin.geometry, 'dispose');
    cache.set(a);
    cache.set(b);
    expect(cache.get('a')).toBe(a); // «a» pasa a ser el más reciente
    cache.set(c); // expulsa «b»
    expect(cache.get('b')).toBeUndefined();
    expect(cache.size).toBe(2);
    new Group().add(a.scene); // «a» está en la escena
    cache.setCapacity(1);
    expect(cache.get('a')).toBe(a);
    expect(cache.get('c')).toBeUndefined();
    expect(disposeA).not.toHaveBeenCalled();
    a.scene.removeFromParent();
    cache.prune();
    expect(cache.size).toBe(1);
    cache.set(a);
    expect(cache.size).toBe(1);
    const attached = entry('d');
    new Group().add(attached.scene);
    cache.setCapacity(3);
    cache.set(attached);
    cache.clear();
    expect(cache.size).toBe(0);
    expect(disposeA).toHaveBeenCalled();
    expect(new ModelCache(0).size).toBe(0);
  });

  it('estima la memoria y libera geometrías, materiales y texturas', () => {
    const texture = new Texture({ width: 4, height: 2 });
    const material = new MeshStandardMaterial({ map: texture });
    const geometry = new BoxGeometry();
    const group = new Group();
    group.add(new Mesh(geometry, material), new Mesh(geometry, [material]), new Group());
    const expected =
      (geometry.index?.array.byteLength ?? 0) +
      Object.values(geometry.attributes).reduce(
        (total, attribute) => total + attribute.array.byteLength,
        0,
      );
    expect(estimateMemory(group)).toEqual({ geometryBytes: expected, textureBytes: 4 * 2 * 4 });
    const spies = [
      vi.spyOn(geometry, 'dispose'),
      vi.spyOn(material, 'dispose'),
      vi.spyOn(texture, 'dispose'),
    ];
    disposeObject(group);
    for (const spy of spies) expect(spy).toHaveBeenCalled();
    expect(estimateMemory(new Group())).toEqual({ geometryBytes: 0, textureBytes: 0 });
    expect(
      estimateMemory(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: new Texture() })))
        .textureBytes,
    ).toBe(0);
  });
});
