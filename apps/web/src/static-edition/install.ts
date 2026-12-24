/**
 * Arranque de la edición estática: sustituye `fetch` para que las peticiones a /api/v1 las
 * responda la API estática con los datos de ./datos/; el resto (modelos 3D, decodificadores,
 * los propios datos) sigue por la red como siempre.
 */
import { createStaticApi, isApiUrl } from './api';
import { createDataSource } from './data';

export function installStaticApi(): void {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  const api = createStaticApi(createDataSource(new URL('datos/', document.baseURI), nativeFetch));
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    // La URL se lee sin crear otra Request: así no se consume el cuerpo de la original.
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, document.baseURI);
    if (!isApiUrl(url)) {
      return nativeFetch(input, init);
    }
    if (input instanceof Request) {
      return api.handle(init ? new Request(input, init) : input);
    }
    // La URL ya resuelta contra la página: una relativa no sirve fuera del navegador.
    return api.handle(new Request(url, init));
  };
}
