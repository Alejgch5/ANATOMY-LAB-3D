import { absoluteAssetUrl, resolveConfig } from './config';

describe('resolveConfig', () => {
  it('usa las variables del build y quita la barra final', () => {
    expect(
      resolveConfig({
        apiUrl: 'https://api.example.org/',
        assetUrl: 'https://cdn.example.org//',
        hostUri: '192.168.1.20:8081',
      }),
    ).toEqual({ apiUrl: 'https://api.example.org', assetUrl: 'https://cdn.example.org' });
  });

  it('en desarrollo deduce las direcciones del ordenador que sirve Metro', () => {
    expect(resolveConfig({ hostUri: '192.168.1.20:8081' })).toEqual({
      apiUrl: 'http://192.168.1.20:8000',
      assetUrl: 'http://192.168.1.20:5173',
    });
    expect(resolveConfig({ hostUri: 'exp://10.0.2.2:8081/--/' }).apiUrl).toBe(
      'http://10.0.2.2:8000',
    );
  });

  it('sin datos usa localhost', () => {
    expect(resolveConfig({})).toEqual({
      apiUrl: 'http://localhost:8000',
      assetUrl: 'http://localhost:5173',
    });
  });
});

describe('absoluteAssetUrl', () => {
  const config = { apiUrl: 'http://h:8000', assetUrl: 'http://h:5173' };

  it('resuelve las rutas relativas contra el origen de los modelos', () => {
    expect(absoluteAssetUrl(config, '/dev-assets/hra/a.glb')).toBe(
      'http://h:5173/dev-assets/hra/a.glb',
    );
    expect(absoluteAssetUrl(config, 'dev-assets/a.glb')).toBe('http://h:5173/dev-assets/a.glb');
    expect(absoluteAssetUrl(config, 'https://cdn.example.org/a.glb')).toBe(
      'https://cdn.example.org/a.glb',
    );
  });
});
