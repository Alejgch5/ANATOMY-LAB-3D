/**
 * Lectura de archivos locales desde la página del visor.
 *
 * La app descarga y verifica los modelos de forma nativa y la página los lee del
 * almacenamiento del dispositivo, con URL relativas a la propia página (o file://).
 * ``fetch()`` no admite el esquema file:// en Chromium (la WebView de Android), mientras que
 * XMLHttpRequest sí lo hace cuando la WebView lo permite (``allowFileAccessFromFileURLs``); en
 * WebKit (iOS) funciona igual. Nada se descarga de la red.
 */
import { isLocalUrl } from '../protocol';

export type XhrFactory = () => XMLHttpRequest;

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function abortError(): DOMException {
  return new DOMException('Lectura cancelada.', 'AbortError');
}

/** Lee un archivo local con XMLHttpRequest y lo entrega como una Response de fetch. */
export function readLocalFile(
  url: string,
  signal: AbortSignal | null | undefined,
  createXhr: XhrFactory,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const xhr = createXhr();
    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    xhr.open('GET', url, true);
    xhr.responseType = 'arraybuffer';
    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      const body = xhr.response as ArrayBuffer | null;
      // Con file:// el estado es 0 aunque la lectura salga bien; sin datos es un error.
      // (Servida por HTTP, como en las pruebas de la página, el estado es el habitual.)
      if (!body || (xhr.status !== 0 && (xhr.status < 200 || xhr.status >= 300))) {
        reject(new TypeError(`No se pudo leer ${url}.`));
        return;
      }
      resolve(
        new Response(body, {
          status: 200,
          headers: { 'content-length': String(body.byteLength) },
        }),
      );
    };
    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new TypeError(`No se pudo leer ${url}.`));
    };
    xhr.onabort = () => reject(abortError());
    xhr.send();
  });
}

/**
 * ``fetch`` para el núcleo del visor: las URL locales (relativas o file://) se leen con
 * XMLHttpRequest y el resto no se admite (la página no descarga nada de la red: ADR 0041).
 */
export function createLocalFetch(createXhr: XhrFactory = () => new XMLHttpRequest()): typeof fetch {
  return (input, init) => {
    const url = urlOf(input);
    if (!isLocalUrl(url)) {
      return Promise.reject(new TypeError(`El visor solo lee archivos locales: ${url}.`));
    }
    return readLocalFile(url, init?.signal, createXhr);
  };
}

/** Lee y analiza un JSON local (el manifiesto que la app escribe junto al modelo). */
export async function readLocalJson(
  url: string,
  createXhr: XhrFactory = () => new XMLHttpRequest(),
): Promise<unknown> {
  if (!isLocalUrl(url)) throw new TypeError(`El visor solo lee archivos locales: ${url}.`);
  const response = await readLocalFile(url, null, createXhr);
  return (await response.json()) as unknown;
}
