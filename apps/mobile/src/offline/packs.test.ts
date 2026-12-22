import { mockFetch } from '../test/fetch';
import { ASSET_ID, GLB_LOW } from '../test/manifest';
import { fileSystemMock } from '../test/mocks';
import {
  CONTENT_URL,
  LOW_URL,
  makePack,
  packContentText as contentText,
  serveText as serve,
} from '../test/packs';
import { offlineCards } from './content';
import { IntegrityError, rememberCachedModel } from './models';
import {
  downloadPack,
  NoSpaceError,
  packSize,
  packStatus,
  planPack,
  removeAllPacks,
  removePack,
  SPACE_MARGIN,
  storageUsage,
  UnsupportedPackError,
} from './packs';
import { fileAt, readIndex, readJson } from './storage';

const fs = fileSystemMock();
const sha = (text: string) => fs.sha256(text);

beforeEach(() => fs.reset());

describe('descarga de un paquete', () => {
  it('descarga el contenido y el modelo, comprueba sus sumas y lo registra', async () => {
    const text = contentText();
    mockFetch().on('GET', CONTENT_URL, serve(text));
    fs.setDownload(LOW_URL, GLB_LOW);
    const pack = makePack(text);
    const progress: number[] = [];

    const record = await downloadPack(pack, 'LOW', (value) => progress.push(value));

    expect(record).toMatchObject({
      assetId: ASSET_ID,
      lod: 'LOW',
      contentVersion: sha(text),
      content: { path: `packs/${ASSET_ID}/content-${sha(text)}.json`, sha256: sha(text) },
      model: { path: `models/${ASSET_ID}/1.0.0/low.glb`, sha256: sha(GLB_LOW) },
      manifest: { path: `models/${ASSET_ID}/1.0.0/manifest-low.json` },
    });
    expect(readIndex().packs[ASSET_ID]).toEqual(record);
    expect(progress.at(-1)).toBe(1);
    expect(progress.every((value, index) => index === 0 || value >= progress[index - 1]!)).toBe(
      true,
    );
    // El manifiesto local apunta al archivo descargado, relativo a la página del visor.
    const local = readJson<{ asset: { files: { url: string }[] } }>(record.manifest.path);
    expect(local?.asset.files.map((file) => file.url)).toEqual([record.model.path]);
    expect(fs.files().some((uri) => uri.endsWith('.part'))).toBe(false);
    expect(packStatus(pack, record, 'LOW')).toBe('current');
    expect((await offlineCards()).map((card) => card.names.es.preferred)).toEqual([
      'Músculo de ejemplo',
    ]);
    expect(packSize(record)).toBe(record.content.size + record.model.size + record.manifest.size);
  });

  it('descarta el contenido si no coincide con su versión y no registra nada', async () => {
    const text = contentText();
    mockFetch().on('GET', CONTENT_URL, serve(`${text} `));
    fs.setDownload(LOW_URL, GLB_LOW);

    await expect(downloadPack(makePack(text), 'LOW')).rejects.toBeInstanceOf(IntegrityError);
    expect(readIndex().packs).toEqual({});
    expect(fs.files()).toEqual([]);
  });

  it('no empieza si no cabe con margen', async () => {
    const text = contentText();
    const fetch = mockFetch();
    const pack = makePack(text);
    fs.setAvailableSpace(SPACE_MARGIN + 10);

    await expect(downloadPack(pack, 'LOW')).rejects.toEqual(
      expect.objectContaining({
        name: 'NoSpaceError',
        needed: planPack(pack, undefined, 'LOW').bytes,
      }),
    );
    await expect(downloadPack(pack, 'LOW')).rejects.toBeInstanceOf(NoSpaceError);
    expect(fetch.calls).toHaveLength(0);
  });

  it('un formato más nuevo que la app no se descarga', async () => {
    const pack = makePack(contentText(), { format_version: 2 });

    expect(packStatus(pack, undefined, 'LOW')).toBe('unsupported');
    await expect(downloadPack(pack, 'LOW')).rejects.toBeInstanceOf(UnsupportedPackError);
  });

  it('elige el nivel de detalle preferido y lo conserva al actualizar', () => {
    const pack = makePack(contentText());

    expect(planPack(pack, undefined, 'MEDIUM').file?.lod).toBe('MEDIUM');
    expect(planPack(pack, undefined, 'LOW')).toMatchObject({
      contentChanged: true,
      modelChanged: true,
      bytes: pack.content_bytes + 17,
    });
  });
});

describe('actualización y borrado', () => {
  async function install(text: string) {
    mockFetch().on('GET', CONTENT_URL, serve(text));
    fs.setDownload(LOW_URL, GLB_LOW);
    return downloadPack(makePack(text), 'LOW');
  }

  it('si solo cambian las fichas, no vuelve a bajar el modelo', async () => {
    const old = await install(contentText());
    const text = contentText('Músculo renombrado');
    mockFetch().on('GET', CONTENT_URL, serve(text));
    fs.setDownload(LOW_URL, new Error('El modelo no debería descargarse otra vez'));
    const pack = makePack(text);
    expect(packStatus(pack, old, 'LOW')).toBe('outdated');
    expect(planPack(pack, old, 'LOW')).toMatchObject({ contentChanged: true, modelChanged: false });

    const record = await downloadPack(pack, 'LOW');

    expect(record.model).toEqual(old.model);
    expect(fileAt(old.content.path).exists).toBe(false);
    expect((await offlineCards())[0]?.names.es.preferred).toBe('Músculo renombrado');
  });

  it('con una versión nueva del modelo borra la carpeta anterior', async () => {
    const old = await install(contentText());
    const text = contentText();
    mockFetch().on('GET', CONTENT_URL, serve(text));
    fs.setDownload(LOW_URL, GLB_LOW);

    const record = await downloadPack(makePack(text, { asset_version: '1.1.0' }), 'LOW');

    expect(record.model.path).toBe(`models/${ASSET_ID}/1.1.0/low.glb`);
    expect(fileAt(old.model.path).exists).toBe(false);
    expect(fileAt(record.model.path).exists).toBe(true);
  });

  it('al borrar conserva lo que usa la caché del visor', async () => {
    const record = await install(contentText());
    rememberCachedModel({
      assetId: ASSET_ID,
      version: '1.0.0',
      lod: 'LOW',
      model: record.model,
      manifest: record.manifest,
      lastUsed: '2026-12-21T10:00:00Z',
    });

    removePack(ASSET_ID);

    expect(readIndex().packs).toEqual({});
    expect(fileAt(record.content.path).exists).toBe(false);
    expect(fileAt(record.model.path).exists).toBe(true);
    expect(storageUsage().packs).toBe(0);
  });

  it('borra todas las descargas', async () => {
    const record = await install(contentText());
    expect(storageUsage()).toMatchObject({ packs: packSize(record), cache: 0 });

    removeAllPacks();

    expect(readIndex().packs).toEqual({});
    expect(fs.files()).toEqual(['file:///documents/anatomy-lab/index.json']);
  });
});
