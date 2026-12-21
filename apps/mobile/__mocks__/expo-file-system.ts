/**
 * Doble de expo-file-system para las pruebas: un sistema de archivos en memoria con la misma
 * API que usa la app (File, Directory, Paths y descargas). Las descargas se preparan con
 * ``__fs.setDownload(url, datos)``; el SHA-256 se calcula de verdad.
 */
import { createHash } from 'node:crypto';

type Entry = { kind: 'file'; data: Uint8Array } | { kind: 'dir' };

const entries = new Map<string, Entry>();
const downloads = new Map<string, Uint8Array | Error>();
let available = 8 * 1024 ** 3;

const ROOTS = ['file:///documents', 'file:///cache'];

function normalize(uri: string): string {
  return uri.replace(/\/+$/, '');
}

function joinUris(parts: readonly (string | { uri: string })[]): string {
  const [first, ...rest] = parts.map((part) => (typeof part === 'string' ? part : part.uri));
  let uri = normalize(first ?? '');
  for (const part of rest) uri = `${uri}/${part.replace(/^\/+/, '').replace(/\/+$/, '')}`;
  return uri;
}

function parentOf(uri: string): string {
  return uri.slice(0, uri.lastIndexOf('/'));
}

function isDir(uri: string): boolean {
  return ROOTS.includes(uri) || entries.get(uri)?.kind === 'dir';
}

function encode(content: string | Uint8Array | ArrayBuffer): Uint8Array {
  if (typeof content === 'string') return new TextEncoder().encode(content);
  return content instanceof Uint8Array ? content : new Uint8Array(content);
}

export const __fs = {
  reset(): void {
    entries.clear();
    downloads.clear();
    available = 8 * 1024 ** 3;
  },
  setDownload(url: string, data: string | Uint8Array | Error): void {
    downloads.set(url, data instanceof Error ? data : encode(data));
  },
  setAvailableSpace(bytes: number): void {
    available = bytes;
  },
  files(): string[] {
    return [...entries]
      .filter(([, entry]) => entry.kind === 'file')
      .map(([uri]) => uri)
      .sort();
  },
  /** SHA-256 en hexadecimal de un texto (para preparar manifiestos en las pruebas). */
  sha256(text: string): string {
    return createHash('sha256').update(text).digest('hex');
  },
  read(uri: string): string {
    const entry = entries.get(normalize(uri));
    if (entry?.kind !== 'file') throw new Error(`No existe ${uri}`);
    return new TextDecoder().decode(entry.data);
  },
};

export class File {
  readonly uri: string;

  constructor(...uris: (string | File | Directory)[]) {
    this.uri = joinUris(uris);
  }

  get name(): string {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }

  get exists(): boolean {
    return entries.get(this.uri)?.kind === 'file';
  }

  get size(): number {
    const entry = entries.get(this.uri);
    return entry?.kind === 'file' ? entry.data.byteLength : 0;
  }

  get parentDirectory(): Directory {
    return new Directory(parentOf(this.uri));
  }

  private data(): Uint8Array {
    const entry = entries.get(this.uri);
    if (entry?.kind !== 'file') throw new Error(`No existe el archivo ${this.uri}`);
    return entry.data;
  }

  textSync(): string {
    return new TextDecoder().decode(this.data());
  }

  text(): Promise<string> {
    return Promise.resolve(this.textSync());
  }

  bytes(): Promise<Uint8Array> {
    return Promise.resolve(this.data());
  }

  create(options: { intermediates?: boolean; overwrite?: boolean } = {}): void {
    if (!isDir(parentOf(this.uri))) {
      if (!options.intermediates) throw new Error(`No existe la carpeta de ${this.uri}`);
      new Directory(parentOf(this.uri)).create({ intermediates: true, idempotent: true });
    }
    if (this.exists && !options.overwrite) throw new Error(`Ya existe ${this.uri}`);
    entries.set(this.uri, { kind: 'file', data: new Uint8Array() });
  }

  writeSync(content: string | Uint8Array | ArrayBuffer): void {
    if (!isDir(parentOf(this.uri))) throw new Error(`No existe la carpeta de ${this.uri}`);
    entries.set(this.uri, { kind: 'file', data: encode(content) });
  }

  write(content: string | Uint8Array | ArrayBuffer): Promise<void> {
    this.writeSync(content);
    return Promise.resolve();
  }

  delete(): void {
    if (!this.exists) throw new Error(`No existe el archivo ${this.uri}`);
    entries.delete(this.uri);
  }

  async copy(destination: File | Directory): Promise<void> {
    const target =
      destination instanceof Directory ? new File(destination, this.name) : destination;
    target.writeSync(this.data());
    return Promise.resolve();
  }

  async move(destination: File | Directory): Promise<void> {
    await this.copy(destination);
    entries.delete(this.uri);
  }

  digest(algorithm: string): Promise<string> {
    const name = algorithm.toLowerCase().replace('-', '');
    return Promise.resolve(createHash(name).update(this.data()).digest('hex'));
  }

  static downloadFileAsync(
    url: string,
    destination: File | Directory,
    options: {
      idempotent?: boolean;
      onProgress?: (progress: { bytesWritten: number; totalBytes: number }) => void;
      signal?: AbortSignal;
    } = {},
  ): Promise<File> {
    const data = downloads.get(url);
    if (options.signal?.aborted) {
      return Promise.reject(Object.assign(new Error('Abortada'), { name: 'AbortError' }));
    }
    if (!data) return Promise.reject(new Error(`No se puede descargar ${url}`));
    if (data instanceof Error) return Promise.reject(data);
    const target =
      destination instanceof Directory
        ? new File(destination, url.slice(url.lastIndexOf('/') + 1))
        : destination;
    if (target.exists && !options.idempotent) {
      return Promise.reject(new Error(`Ya existe ${target.uri}`));
    }
    options.onProgress?.({ bytesWritten: data.byteLength / 2, totalBytes: data.byteLength });
    target.writeSync(data);
    options.onProgress?.({ bytesWritten: data.byteLength, totalBytes: data.byteLength });
    return Promise.resolve(target);
  }
}

export class Directory {
  readonly uri: string;

  constructor(...uris: (string | File | Directory)[]) {
    this.uri = joinUris(uris);
  }

  get name(): string {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }

  get exists(): boolean {
    return isDir(this.uri);
  }

  get size(): number {
    let total = 0;
    for (const [uri, entry] of entries) {
      if (entry.kind === 'file' && uri.startsWith(`${this.uri}/`)) total += entry.data.byteLength;
    }
    return total;
  }

  create(options: { intermediates?: boolean; idempotent?: boolean } = {}): void {
    if (this.exists) {
      if (options.idempotent) return;
      throw new Error(`Ya existe ${this.uri}`);
    }
    const parent = parentOf(this.uri);
    if (!isDir(parent)) {
      if (!options.intermediates) throw new Error(`No existe la carpeta de ${this.uri}`);
      new Directory(parent).create({ intermediates: true, idempotent: true });
    }
    entries.set(this.uri, { kind: 'dir' });
  }

  delete(): void {
    if (!this.exists) throw new Error(`No existe la carpeta ${this.uri}`);
    for (const uri of [...entries.keys()]) {
      if (uri === this.uri || uri.startsWith(`${this.uri}/`)) entries.delete(uri);
    }
  }

  list(): (File | Directory)[] {
    const children: (File | Directory)[] = [];
    for (const [uri, entry] of entries) {
      if (parentOf(uri) === this.uri) {
        children.push(entry.kind === 'dir' ? new Directory(uri) : new File(uri));
      }
    }
    return children.sort((a, b) => a.uri.localeCompare(b.uri));
  }
}

export const Paths = {
  get document(): Directory {
    return new Directory('file:///documents');
  },
  get cache(): Directory {
    return new Directory('file:///cache');
  },
  get availableDiskSpace(): number {
    return available;
  },
  get totalDiskSpace(): number {
    return 64 * 1024 ** 3;
  },
};
