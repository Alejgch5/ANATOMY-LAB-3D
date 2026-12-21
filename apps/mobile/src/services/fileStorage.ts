/**
 * Almacenamiento clave-valor en un archivo JSON de la carpeta de documentos, con la interfaz
 * síncrona que espera el middleware «persist» de Zustand. Solo para datos pequeños y no
 * sensibles (preferencias); las credenciales van al llavero (secureStorage.ts).
 */
import { File, Paths } from 'expo-file-system';
import type { StateStorage } from 'zustand/middleware';

function readAll(file: File): Record<string, string> {
  try {
    if (!file.exists) return {};
    const parsed: unknown = JSON.parse(file.textSync());
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {}; // archivo dañado: se empieza de cero
  }
}

export function createFileStorage(
  name: string,
  file = new File(Paths.document, name),
): StateStorage {
  const write = (values: Record<string, string>) => {
    if (!file.exists) file.create({ intermediates: true });
    file.writeSync(JSON.stringify(values));
  };
  return {
    getItem: (key) => readAll(file)[key] ?? null,
    setItem: (key, value) => write({ ...readAll(file), [key]: value }),
    removeItem: (key) => {
      const values = readAll(file);
      delete values[key];
      write(values);
    },
  };
}
