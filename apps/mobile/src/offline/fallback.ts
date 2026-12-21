import { ApiError } from '@anatomy-lab/api-client';

/** No hay conexión y el contenido pedido no está descargado. */
export class OfflineUnavailableError extends Error {
  constructor() {
    super('Sin conexión y sin contenido descargado.');
    this.name = 'OfflineUnavailableError';
  }
}

/** La petición no llegó al servidor (ApiError con estado 0). */
export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}

/**
 * Pide los datos a la API y, si no hay conexión, los busca en lo descargado. Los errores del
 * servidor (404, 500...) no se ocultan con contenido local, que podría estar desfasado.
 */
export async function withOfflineFallback<T>(
  online: () => Promise<T>,
  offline: () => Promise<T | null>,
): Promise<T> {
  try {
    return await online();
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    const local = await offline();
    if (local !== null) return local;
    throw new OfflineUnavailableError();
  }
}
