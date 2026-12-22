/** Doble de expo-secure-store para las pruebas: un llavero en memoria. */
const items = new Map<string, string>();

export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY';
export type SecureStoreOptions = { keychainAccessible?: string };

export const __secureStore = {
  reset: () => items.clear(),
  snapshot: () => Object.fromEntries(items),
};

export function getItemAsync(key: string): Promise<string | null> {
  return Promise.resolve(items.get(key) ?? null);
}

export function setItemAsync(key: string, value: string): Promise<void> {
  items.set(key, value);
  return Promise.resolve();
}

export function deleteItemAsync(key: string): Promise<void> {
  items.delete(key);
  return Promise.resolve();
}
