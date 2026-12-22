/**
 * Acceso tipado a los dobles de los módulos nativos (apps/mobile/__mocks__), que Jest usa en
 * lugar de los paquetes reales. Se importan por el mismo nombre que la app para obtener la
 * misma instancia del doble.
 */
import * as FileSystem from 'expo-file-system';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';

export interface FileSystemMock {
  reset(): void;
  setDownload(url: string, data: string | Uint8Array | Error): void;
  setAvailableSpace(bytes: number): void;
  files(): string[];
  read(uri: string): string;
  sha256(text: string): string;
}

export interface SecureStoreMock {
  reset(): void;
  snapshot(): Record<string, string>;
}

export interface NetworkMock {
  reset(): void;
  set(state: { type?: string; isConnected?: boolean; isInternetReachable?: boolean }): void;
  listeners(): number;
}

export function fileSystemMock(): FileSystemMock {
  return (FileSystem as unknown as { __fs: FileSystemMock }).__fs;
}

export function secureStoreMock(): SecureStoreMock {
  return (SecureStore as unknown as { __secureStore: SecureStoreMock }).__secureStore;
}

export function networkMock(): NetworkMock {
  return (Network as unknown as { __network: NetworkMock }).__network;
}
