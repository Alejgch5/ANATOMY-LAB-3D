import { describe, expect, it } from 'vitest';

import { createLocalFetch, readLocalFile, readLocalJson, type XhrFactory } from './localFetch';

type Outcome =
  | { kind: 'load'; status: number; body: ArrayBuffer | null }
  | { kind: 'error' }
  | { kind: 'pending' };

/** XMLHttpRequest mínimo: responde en una microtarea con el resultado indicado. */
class FakeXhr {
  status = 0;
  response: ArrayBuffer | null = null;
  responseType = '';
  url = '';
  aborted = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor(private readonly outcome: Outcome) {}

  open(_method: string, url: string): void {
    this.url = url;
  }

  send(): void {
    queueMicrotask(() => {
      if (this.aborted) return;
      if (this.outcome.kind === 'load') {
        this.status = this.outcome.status;
        this.response = this.outcome.body;
        this.onload?.();
      } else if (this.outcome.kind === 'error') {
        this.onerror?.();
      }
    });
  }

  abort(): void {
    this.aborted = true;
    this.onabort?.();
  }
}

function factory(outcome: Outcome): { create: XhrFactory; made: FakeXhr[] } {
  const made: FakeXhr[] = [];
  return {
    made,
    create: () => {
      const xhr = new FakeXhr(outcome);
      made.push(xhr);
      return xhr as unknown as XMLHttpRequest;
    },
  };
}

const bytes = (text: string) => new TextEncoder().encode(text).buffer;

describe('readLocalFile', () => {
  it('con file:// el estado 0 con datos es un éxito', async () => {
    const { create, made } = factory({ kind: 'load', status: 0, body: bytes('glb') });
    const response = await readLocalFile('file:///docs/modelo.glb', null, create);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe('3');
    expect(new TextDecoder().decode(await response.arrayBuffer())).toBe('glb');
    expect(made[0]?.responseType).toBe('arraybuffer');
  });

  it('servida por HTTP respeta el estado de la respuesta', async () => {
    const ok = factory({ kind: 'load', status: 200, body: bytes('x') });
    await expect(readLocalFile('models/a.glb', null, ok.create)).resolves.toBeInstanceOf(Response);
    const missing = factory({ kind: 'load', status: 404, body: bytes('no') });
    await expect(readLocalFile('models/b.glb', null, missing.create)).rejects.toThrow(TypeError);
  });

  it('sin datos o con error de lectura falla', async () => {
    const empty = factory({ kind: 'load', status: 0, body: null });
    await expect(readLocalFile('file:///x.glb', null, empty.create)).rejects.toThrow(TypeError);
    const broken = factory({ kind: 'error' });
    await expect(readLocalFile('file:///x.glb', null, broken.create)).rejects.toThrow(TypeError);
  });

  it('se puede cancelar antes o durante la lectura', async () => {
    const pending = factory({ kind: 'pending' });
    const before = new AbortController();
    before.abort();
    await expect(readLocalFile('file:///x.glb', before.signal, pending.create)).rejects.toThrow(
      'Lectura cancelada.',
    );
    expect(pending.made).toHaveLength(0);
    const during = new AbortController();
    const reading = readLocalFile('file:///x.glb', during.signal, pending.create);
    during.abort();
    await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
    expect(pending.made[0]?.aborted).toBe(true);
  });
});

describe('createLocalFetch', () => {
  it('lee URL locales y rechaza las de la red', async () => {
    const { create, made } = factory({ kind: 'load', status: 0, body: bytes('glb') });
    const localFetch = createLocalFetch(create);
    await expect(localFetch('models/a/low.glb')).resolves.toBeInstanceOf(Response);
    await expect(localFetch(new URL('file:///docs/a.glb'))).resolves.toBeInstanceOf(Response);
    await expect(localFetch(new Request('https://cdn.example.com/a.glb'))).rejects.toThrow(
      'El visor solo lee archivos locales',
    );
    expect(made.map((xhr) => xhr.url)).toEqual(['models/a/low.glb', 'file:///docs/a.glb']);
  });
});

describe('readLocalJson', () => {
  it('analiza el manifiesto local y rechaza URL de la red', async () => {
    const { create } = factory({ kind: 'load', status: 0, body: bytes('{"a":1}') });
    await expect(readLocalJson('models/a/manifest.json', create)).resolves.toEqual({ a: 1 });
    await expect(readLocalJson('https://example.com/m.json', create)).rejects.toThrow(TypeError);
  });
});
