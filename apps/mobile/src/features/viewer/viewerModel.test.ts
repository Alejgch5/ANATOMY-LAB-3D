import { mockFetch } from '../../test/fetch';
import { ASSET_ID, GLB_LOW, manifest } from '../../test/manifest';
import { fileSystemMock } from '../../test/mocks';
import { installPack } from '../../test/offlinePack';
import { OfflineUnavailableError } from '../../offline/fallback';
import { readCache } from '../../offline/models';
import { writeJson } from '../../offline/storage';
import { NoModelFileError, prepareViewerModel } from './viewerModel';

const fs = fileSystemMock();
const MANIFEST_URL = `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`;

beforeEach(() => fs.reset());

describe('modelo que abre el visor', () => {
  it('usa el modelo de un paquete descargado sin pedir nada', async () => {
    const pack = installPack(ASSET_ID, []);
    writeJson(pack.manifest.path, manifest());
    const fetch = mockFetch();

    const model = await prepareViewerModel(ASSET_ID, 'LOW');

    expect(model.source).toBe('pack');
    expect(model.manifestPath).toBe(pack.manifest.path);
    expect(fetch.calls).toHaveLength(0);
  });

  it('descarga el nivel preferido a la caché y escribe su manifiesto local', async () => {
    mockFetch().on('GET', MANIFEST_URL, { body: manifest({ LOW: fs.sha256(GLB_LOW) }) });
    fs.setDownload('http://assets.test/dev-assets/ficticio/low.glb', GLB_LOW);

    const model = await prepareViewerModel(ASSET_ID, 'LOW');

    expect(model.source).toBe('download');
    expect(model.manifestPath).toBe(`models/${ASSET_ID}/1.0.0/manifest-low.json`);
    expect(readCache()[ASSET_ID]?.lod).toBe('LOW');
  });

  it('sin conexión abre el de la caché y, si no está, lo explica', async () => {
    mockFetch().on('GET', MANIFEST_URL, new TypeError('sin red'));
    await expect(prepareViewerModel(ASSET_ID, 'LOW')).rejects.toBeInstanceOf(
      OfflineUnavailableError,
    );

    mockFetch()
      .on('GET', MANIFEST_URL, { body: manifest({ LOW: fs.sha256(GLB_LOW) }) })
      .on('GET', MANIFEST_URL, new TypeError('sin red'));
    fs.setDownload('http://assets.test/dev-assets/ficticio/low.glb', GLB_LOW);
    await prepareViewerModel(ASSET_ID, 'LOW');
    const offline = await prepareViewerModel(ASSET_ID, 'LOW');

    expect(offline.source).toBe('cache');
  });

  it('un modelo sin archivos abribles no se puede mostrar', async () => {
    const data = manifest();
    mockFetch().on('GET', MANIFEST_URL, { body: { ...data, asset: { ...data.asset, files: [] } } });

    await expect(prepareViewerModel(ASSET_ID, 'LOW')).rejects.toBeInstanceOf(NoModelFileError);
  });
});
