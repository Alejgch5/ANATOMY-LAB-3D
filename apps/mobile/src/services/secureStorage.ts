/**
 * Credenciales en el almacenamiento seguro del sistema (Keychain en iOS, Keystore en
 * Android) con expo-secure-store: solo este dispositivo, accesible tras el primer desbloqueo
 * (para poder renovar la sesión con la app en segundo plano). ADR 0042.
 */
import type { User } from '@anatomy-lab/api-client';
import * as SecureStore from 'expo-secure-store';

const REFRESH_KEY = 'anatomy-lab.refresh-token';
const USER_KEY = 'anatomy-lab.user';
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export async function readRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_KEY, OPTIONS);
}

export async function readStoredUser(): Promise<User | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY, OPTIONS);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export async function storeSession(refresh: string, user: User): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_KEY, refresh, OPTIONS);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user), OPTIONS);
}

export async function forgetSession(): Promise<void> {
  await SecureStore.deleteItemAsync(REFRESH_KEY, OPTIONS);
  await SecureStore.deleteItemAsync(USER_KEY, OPTIONS);
}
