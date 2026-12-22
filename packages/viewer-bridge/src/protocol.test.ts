import { describe, expect, it, vi } from 'vitest';

import {
  BRIDGE_SOURCE,
  BRIDGE_VERSION,
  type BridgeCommand,
  type BridgeEvent,
  type BridgeState,
  commandScript,
  configScript,
  decodeCommand,
  decodeEvent,
  encodeCommand,
  encodeEvent,
  isLocalUrl,
  MAX_IDS,
  parseCommand,
  parseEvent,
} from './protocol';

const ID = '9897a9b1-c4a1-47d2-996a-af84986e136f';
const OTHER = 'ff27d2f4-5a32-4e43-90f8-3b36b871f2db';

const STATE: BridgeState = {
  status: 'ready',
  progress: 1,
  error: null,
  asset: { id: ID, title: 'Modelo', lod: 'LOW', fictitious: false },
  structures: 3,
  layers: [{ layer: 'BONES', visible: true, opacity: 1, dissected: false, structures: 3 }],
  selection: [ID],
  pickedSide: null,
  hidden: 0,
  isolated: null,
  locked: false,
  quality: 'LOW',
};

describe('sobre del protocolo', () => {
  it('codifica y decodifica comandos y eventos con origen y versión', () => {
    const command: BridgeCommand = { type: 'select', id: ID };
    const raw = encodeCommand(command);
    expect(JSON.parse(raw)).toEqual({
      source: BRIDGE_SOURCE,
      version: BRIDGE_VERSION,
      message: command,
    });
    expect(decodeCommand(raw)).toEqual(command);
    const event: BridgeEvent = { type: 'pick', structureId: ID, laterality: 'LEFT', locked: false };
    expect(decodeEvent(encodeEvent(event))).toEqual(event);
  });

  it('ignora mensajes de otro origen, de otra versión o mal formados', () => {
    expect(decodeCommand('{no es json')).toBeNull();
    expect(decodeCommand(42)).toBeNull();
    expect(decodeCommand(JSON.stringify([1, 2]))).toBeNull();
    expect(
      decodeCommand(JSON.stringify({ source: 'otro', version: 1, message: { type: 'showAll' } })),
    ).toBeNull();
    expect(
      decodeEvent(
        JSON.stringify({ source: BRIDGE_SOURCE, version: 2, message: { type: 'ready' } }),
      ),
    ).toBeNull();
  });

  it('el script de un comando lo entrega como texto, sin poder romper el código', () => {
    const receive = vi.fn<(raw: string) => void>();
    const command: BridgeCommand = { type: 'load', manifestUrl: "models/a'b/manifest.json" };
    const script = commandScript(command);
    expect(script.endsWith('true;')).toBe(true);
    // Se evalúa el script generado, como hará la WebView.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const run = new Function('window', script) as (window: unknown) => unknown;
    run({ anatomyBridge: { receive } });
    expect(receive).toHaveBeenCalledTimes(1);
    expect(decodeCommand(receive.mock.calls[0]?.[0])).toEqual(command);
    // Sin la página lista, el script no falla.
    expect(() => run({})).not.toThrow();
  });
});

describe('ajustes inyectados', () => {
  it('declara la configuración antes de que cargue la página', () => {
    const page: { anatomyBridgeConfig?: unknown } = {};
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const run = new Function('window', configScript({ quality: 'MEDIUM', locale: 'en' })) as (
      window: unknown,
    ) => unknown;
    run(page);
    expect(page.anatomyBridgeConfig).toEqual({ quality: 'MEDIUM', locale: 'en' });
  });
});

describe('URL locales', () => {
  it('admite file:// y rutas relativas a la página; nunca la red', () => {
    expect(isLocalUrl('file:///data/user/0/app/files/anatomy-lab/models/a/manifest.json')).toBe(
      true,
    );
    expect(isLocalUrl('models/a/1.0.0/manifest.json')).toBe(true);
    expect(isLocalUrl('https://cdn.example.com/modelo.glb')).toBe(false);
    expect(isLocalUrl('http://10.0.2.2:5173/modelo.glb')).toBe(false);
    expect(isLocalUrl('//cdn.example.com/modelo.glb')).toBe(false);
    expect(isLocalUrl('javascript:alert(1)')).toBe(false);
    expect(isLocalUrl('data:text/plain,hola')).toBe(false);
    expect(isLocalUrl('models/con espacio.glb')).toBe(false);
    expect(isLocalUrl('')).toBe(false);
    expect(isLocalUrl('a'.repeat(2049))).toBe(false);
    expect(isLocalUrl(null)).toBe(false);
  });
});

describe('parseCommand', () => {
  it('acepta cada comando válido', () => {
    const valid: BridgeCommand[] = [
      { type: 'load', manifestUrl: 'models/a/manifest.json' },
      { type: 'select', id: ID },
      { type: 'select', id: null },
      { type: 'setSelection', ids: [ID, OTHER] },
      { type: 'lockSelection', ids: [ID] },
      { type: 'lockSelection', ids: null },
      { type: 'frame', ids: [ID] },
      { type: 'frameAll' },
      { type: 'hide', ids: [ID] },
      { type: 'show', ids: [ID] },
      { type: 'showAll' },
      { type: 'isolate', ids: [ID], mode: 'ghost' },
      { type: 'clearIsolation' },
      { type: 'setLayerVisible', layer: 'MUSCLES', visible: false },
      { type: 'setLayerOpacity', layer: 'UNASSIGNED', value: 0.5 },
      { type: 'setView', view: 'POSTERIOR' },
      { type: 'applyScene', scene: { view: 'ANTERIOR', select: [ID] } },
      { type: 'resetAll' },
    ];
    for (const command of valid) expect(parseCommand(command)).toEqual(command);
  });

  it('rechaza comandos con datos inválidos', () => {
    const invalid: unknown[] = [
      null,
      { type: 42 },
      { type: 'desconocido' },
      { type: 'load', manifestUrl: 'https://example.com/m.json' },
      { type: 'select', id: 'no-es-uuid' },
      { type: 'setSelection', ids: ['x'] },
      { type: 'setSelection', ids: Array.from({ length: MAX_IDS + 1 }, () => ID) },
      { type: 'lockSelection', ids: 'x' },
      { type: 'isolate', ids: [ID], mode: 'blur' },
      { type: 'setLayerVisible', layer: 'muscular', visible: false },
      { type: 'setLayerVisible', layer: 'MUSCLES', visible: 'no' },
      { type: 'setLayerOpacity', layer: 'MUSCLES', value: 1.5 },
      { type: 'setLayerOpacity', layer: 'MUSCLES', value: Number.NaN },
      { type: 'setView', view: 'OBLIQUE' },
      { type: 'applyScene', scene: [] },
    ];
    for (const command of invalid) expect(parseCommand(command)).toBeNull();
  });
});

describe('parseEvent', () => {
  it('acepta cada evento válido', () => {
    const valid: BridgeEvent[] = [
      { type: 'ready', webgl: true, webgl2: false, quality: 'MEDIUM' },
      { type: 'state', state: STATE },
      { type: 'pick', structureId: null, laterality: null, locked: true },
      { type: 'loaded', assetId: ID, lod: 'LOW', durationMs: 120 },
      { type: 'scene', missing: [ID] },
      { type: 'error', code: 'network', message: 'Sin red' },
    ];
    for (const event of valid) expect(parseEvent(event)).toEqual(event);
  });

  it('completa la lateralidad que falta y rechaza eventos inválidos', () => {
    expect(parseEvent({ type: 'pick', structureId: ID, locked: false })).toEqual({
      type: 'pick',
      structureId: ID,
      laterality: null,
      locked: false,
    });
    const invalid: unknown[] = [
      'texto',
      { type: 'ready', webgl: true, webgl2: true, quality: 'ULTRA' },
      { type: 'state', state: { ...STATE, status: 'roto' } },
      { type: 'pick', structureId: 3, locked: false },
      { type: 'loaded', assetId: ID, lod: 'LOW' },
      { type: 'scene', missing: ['no-es-uuid'] },
      { type: 'error', code: 'x' },
      { type: 'otro' },
    ];
    for (const event of invalid) expect(parseEvent(event)).toBeNull();
  });
});
