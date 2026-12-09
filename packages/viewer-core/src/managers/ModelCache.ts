import type { BufferGeometry, Object3D, Texture } from 'three';

import { isMesh, isTexture, materialsOf } from '../three-utils';

import type { LoadedModel } from './ModelLoader';

/** Libera geometrías, materiales y texturas de un objeto (liberación de memoria, sección 8.6). */
export function disposeObject(object: Object3D): void {
  object.traverse((child) => {
    if (!isMesh(child)) return;
    child.geometry.dispose();
    for (const material of materialsOf(child)) {
      for (const value of Object.values(material)) {
        if (isTexture(value)) value.dispose();
      }
      material.dispose();
    }
  });
}

export interface MemoryEstimate {
  /** Bytes de vértices e índices ya decodificados (lo que ocupa en la GPU, aprox.). */
  geometryBytes: number;
  /** Bytes de texturas sin comprimir (ancho × alto × 4), aproximados. */
  textureBytes: number;
}

function geometryBytes(geometry: BufferGeometry): number {
  let total = geometry.index?.array.byteLength ?? 0;
  for (const attribute of Object.values(geometry.attributes)) total += attribute.array.byteLength;
  return total;
}

/** Estimación de la memoria de un modelo (uso de memoria, sección 18). */
export function estimateMemory(object: Object3D): MemoryEstimate {
  const geometries = new Set<BufferGeometry>();
  const textures = new Set<Texture>();
  object.traverse((child) => {
    if (!isMesh(child)) return;
    geometries.add(child.geometry);
    for (const material of materialsOf(child)) {
      for (const value of Object.values(material)) if (isTexture(value)) textures.add(value);
    }
  });
  let textureBytes = 0;
  for (const texture of textures) {
    const image = texture.image as { width?: number; height?: number } | null | undefined;
    textureBytes += (image?.width ?? 0) * (image?.height ?? 0) * 4;
  }
  return {
    geometryBytes: [...geometries].reduce((total, geometry) => total + geometryBytes(geometry), 0),
    textureBytes,
  };
}

/**
 * Caché LRU de modelos cargados. Al expulsar uno lo libera, salvo que esté en la escena.
 * La capacidad depende del perfil gráfico.
 */
export class ModelCache {
  private readonly entries = new Map<string, LoadedModel>();

  private capacity: number;

  constructor(capacity: number) {
    this.capacity = Math.max(1, capacity);
  }

  get size(): number {
    return this.entries.size;
  }

  get(url: string): LoadedModel | undefined {
    const entry = this.entries.get(url);
    if (entry) {
      this.entries.delete(url);
      this.entries.set(url, entry);
    }
    return entry;
  }

  set(model: LoadedModel): void {
    this.entries.delete(model.url);
    this.entries.set(model.url, model);
    this.evict();
  }

  setCapacity(capacity: number): void {
    this.capacity = Math.max(1, capacity);
    this.evict();
  }

  /** Expulsa lo que sobre (p. ej., cuando un modelo deja de estar en la escena). */
  prune(): void {
    this.evict();
  }

  private evict(): void {
    for (const [url, entry] of this.entries) {
      if (this.entries.size <= this.capacity) return;
      if (entry.scene.parent) continue; // en uso: se conserva
      this.entries.delete(url);
      disposeObject(entry.scene);
    }
  }

  clear(): void {
    for (const entry of this.entries.values()) {
      if (!entry.scene.parent) disposeObject(entry.scene);
    }
    this.entries.clear();
  }
}
