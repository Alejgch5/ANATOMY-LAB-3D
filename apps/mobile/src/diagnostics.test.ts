import { trace } from './diagnostics';

describe('trazas de la variante de pruebas', () => {
  const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_E2E_TRACE;
    info.mockClear();
  });

  it('no escriben nada fuera de la variante de pruebas', () => {
    trace('visor montado');
    expect(info).not.toHaveBeenCalled();
  });

  it('van al registro con EXPO_PUBLIC_E2E_TRACE=1', () => {
    process.env.EXPO_PUBLIC_E2E_TRACE = '1';
    trace('visor montado');
    expect(info).toHaveBeenCalledWith('[traza] visor montado');
  });
});
