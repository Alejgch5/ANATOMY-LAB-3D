import { manifest, ASSET_ID, GLB_LOW, GLB_MEDIUM } from '../test/manifest';
import { fileSystemMock } from '../test/mocks';
import { installPack } from '../test/offlinePack';
import {
  cachedModel,
  cacheSize,
  chooseModelFile,
  clearCache,
  downloadModelFile,
  IntegrityError,
  readCache,
  rememberCachedModel,
  writeLocalManifest,
} from './models';
import { fileAt, readJson } from './storage';

const fs = fileSystemMock();
const sha = (text: string) => fs.sha256(text);
const ASSETS = 'http://assets.test/dev-assets/ficticio';

beforeEach(() => fs.reset());

describe('elección del nivel de detalle', () => {
  it('sigue la preferencia del usuario y nunca ofrece uno sin archivo', () => {
    const files = manifest().asset.files;
    expect(chooseModelFile(files, 'LOW')?.lod).toBe('LOW');
    expect(chooseModelFile(files, 'MEDIUM')?.lod).toBe('MEDIUM');
    expect(
      chooseModelFile(
        files.filter((file) => file.lod === 'HIGH'),
        'LOW',
      )?.lod,
    ).toBe('HIGH');
    expect(chooseModelFile([{ ...files[0]!, url: null }], 'LOW')).toBeNull();
  });
});

describe('descarga de un archivo del modelo', () => {
  it('descarga, comprueba el SHA-256 e informa del progreso', async () => {
    fs.setDownload(`${ASSETS}/low.glb`, GLB_LOW);
    const file = manifest({ LOW: sha(GLB_LOW) }).asset.files[1]!;
    const progress: number[] = [];

    const stored = await downloadModelFile(ASSET_ID, '1.0.0', file, (value) =>
      progress.push(value),
    );

    expect(stored).toEqual({
      path: `models/${ASSET_ID}/1.0.0/low.glb`,
      size: GLB_LOW.length,
      sha256: sha(GLB_LOW),
    });
    expect(progress.at(-1)).toBe(1);
    expect(fs.read(fileAt(stored.path).uri)).toBe(GLB_LOW);
    expect(fs.files().some((uri) => uri.endsWith('.part'))).toBe(false);
  });

  it('descarta el archivo si no coincide con su suma', async () => {
    fs.setDownload(`${ASSETS}/low.glb`, 'contenido alterado');
    const file = manifest({ LOW: sha(GLB_LOW) }).asset.files[1]!;

    await expect(downloadModelFile(ASSET_ID, '1.0.0', file)).rejects.toBeInstanceOf(IntegrityError);
    expect(fs.files()).toEqual([]);
  });

  it('no vuelve a descargar un archivo que ya está y es correcto', async () => {
    fs.setDownload(`${ASSETS}/low.glb`, GLB_LOW);
    const file = manifest({ LOW: sha(GLB_LOW) }).asset.files[1]!;
    await downloadModelFile(ASSET_ID, '1.0.0', file);
    fs.setDownload(`${ASSETS}/low.glb`, new Error('sin red'));

    await expect(downloadModelFile(ASSET_ID, '1.0.0', file)).resolves.toMatchObject({
      sha256: sha(GLB_LOW),
    });
  });
});

describe('manifiesto local', () => {
  it('apunta al archivo descargado con una URL relativa a la página y sin suma', () => {
    const data = manifest();
    const file = data.asset.files[1]!;
    const stored = writeLocalManifest(data, file, {
      path: `models/${ASSET_ID}/1.0.0/low.glb`,
      size: 17,
      sha256: 'x',
    });

    const local = readJson<typeof data>(stored.path);
    expect(stored.path).toBe(`models/${ASSET_ID}/1.0.0/manifest-low.json`);
    expect(local?.asset.lods).toEqual(['LOW']);
    expect(local?.asset.files).toEqual([
      expect.objectContaining({
        lod: 'LOW',
        url: `models/${ASSET_ID}/1.0.0/low.glb`,
        checksum_sha256: null,
      }),
    ]);
    expect(local?.nodes).toEqual(data.nodes);
  });
});

describe('caché de modelos abiertos sin descargar', () => {
  function cacheModel(id: string, lastUsed: string) {
    const path = `models/${id}/1.0.0/low.glb`;
    fileAt('x').parentDirectory.create({ intermediates: true, idempotent: true });
    const glb = fileAt(path);
    glb.parentDirectory.create({ intermediates: true, idempotent: true });
    glb.writeSync(GLB_MEDIUM);
    const manifestFile = fileAt(`models/${id}/1.0.0/manifest-low.json`);
    manifestFile.writeSync('{}');
    rememberCachedModel({
      assetId: id,
      version: '1.0.0',
      lod: 'LOW',
      model: { path, size: GLB_MEDIUM.length, sha256: null },
      manifest: { path: `models/${id}/1.0.0/manifest-low.json`, size: 2, sha256: null },
      lastUsed,
    });
  }

  it('conserva los dos más recientes y respeta los descargados', () => {
    installPack('a', []);
    cacheModel('a', '2026-12-21T09:00:00Z');
    cacheModel('b', '2026-12-21T10:00:00Z');
    cacheModel('c', '2026-12-21T11:00:00Z');

    expect(Object.keys(readCache()).sort()).toEqual(['b', 'c']);
    // «a» salió de la caché, pero su carpeta es de una descarga: no se borra.
    expect(fileAt('models/a/1.0.0/low.glb').exists).toBe(true);
    expect(cachedModel('c')?.lod).toBe('LOW');
    expect(cacheSize()).toBe(2 * (GLB_MEDIUM.length + 2));
    cacheModel('d', '2026-12-21T12:00:00Z');
    expect(fileAt('models/b/1.0.0/low.glb').exists).toBe(false);

    clearCache();
    expect(readCache()).toEqual({});
    expect(fileAt('models/c/1.0.0/low.glb').exists).toBe(false);
    expect(cachedModel('c')).toBeNull();
  });
});
