import { Box3, type Mesh, type Object3D, PropertyBinding, Vector3 } from 'three';

import { isLayer, type LayerKey, UNASSIGNED } from '../layers';
import { isMesh } from '../three-utils';
import type { Laterality, StructureEntry, ViewerManifest } from '../types';

/** Centro de una instancia (nodo) de una estructura y su lado según el manifiesto. */
export interface InstanceAnchor {
  center: Vector3;
  laterality: Laterality;
}

function depth(object: Object3D): number {
  let count = 0;
  for (let node = object.parent; node; node = node.parent) count += 1;
  return count;
}

/**
 * Índice nodo ↔ estructura construido desde el manifiesto (ADR 0015).
 *
 * Los nombres se normalizan como hace GLTFLoader. Si dos nodos mapeados están anidados,
 * cada malla pertenece al más profundo. Las mallas sin estructura son contexto: se ven,
 * pero no se pueden seleccionar.
 */
export class ModelRegistry {
  private readonly entries = new Map<string, StructureEntry>();
  private readonly meshes = new Map<string, Mesh[]>();
  private readonly instances = new Map<string, { meshes: Mesh[]; laterality: Laterality }[]>();
  private context: Mesh[] = [];
  missingNodes: string[] = [];
  unmappedNodes: string[] = [];

  build(manifest: ViewerManifest, model: Object3D): void {
    this.clear();
    model.updateMatrixWorld(true);
    model.traverse((child) => {
      delete child.userData.structureId;
    });

    const located = manifest.nodes
      .map((node) => ({
        node,
        object: model.getObjectByName(PropertyBinding.sanitizeNodeName(node.node)),
      }))
      .filter((item) => {
        if (!item.object) this.missingNodes.push(item.node.node);
        return Boolean(item.object);
      })
      .sort((a, b) => depth(b.object as Object3D) - depth(a.object as Object3D));

    for (const { node, object } of located) {
      const entry = this.entries.get(node.structure_id) ?? {
        id: node.structure_id,
        code: node.structure_code,
        name: node.name,
        type: node.type,
        layer: isLayer(node.layer) ? node.layer : null,
        lateralities: [],
        systems: [...node.systems],
        regions: [...node.regions],
        version: node.structure_version,
        nodes: [],
      };
      if (!entry.lateralities.includes(node.laterality)) entry.lateralities.push(node.laterality);
      entry.nodes.push(node.node);
      this.entries.set(node.structure_id, entry);
      const assigned: Mesh[] = [];
      (object as Object3D).traverse((child) => {
        if (isMesh(child) && child.userData.structureId === undefined) {
          child.userData.structureId = node.structure_id;
          assigned.push(child);
        }
      });
      if (assigned.length > 0) {
        this.meshes.set(node.structure_id, [
          ...(this.meshes.get(node.structure_id) ?? []),
          ...assigned,
        ]);
        // Cada nodo es una instancia (p. ej., izquierda y derecha de una estructura par).
        this.instances.set(node.structure_id, [
          ...(this.instances.get(node.structure_id) ?? []),
          { meshes: assigned, laterality: node.laterality },
        ]);
      }
    }

    model.traverse((child) => {
      if (isMesh(child) && child.userData.structureId === undefined) {
        this.context.push(child);
        this.unmappedNodes.push(child.name || child.uuid);
      }
    });
  }

  /** Vacía el índice y desmarca las mallas (el modelo puede seguir en caché). */
  clear(): void {
    for (const mesh of [...this.mappedMeshes(), ...this.context]) delete mesh.userData.structureId;
    this.entries.clear();
    this.meshes.clear();
    this.instances.clear();
    this.context = [];
    this.missingNodes = [];
    this.unmappedNodes = [];
  }

  get structures(): StructureEntry[] {
    return [...this.entries.values()].sort((a, b) => a.name.es.localeCompare(b.name.es, 'es'));
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  entry(id: string): StructureEntry | undefined {
    return this.entries.get(id);
  }

  ids(): string[] {
    return [...this.entries.keys()];
  }

  meshesOf(id: string): Mesh[] {
    return this.meshes.get(id) ?? [];
  }

  mappedMeshes(): Mesh[] {
    return [...this.meshes.values()].flat();
  }

  contextMeshes(): Mesh[] {
    return [...this.context];
  }

  structureOf(object: Object3D | null | undefined): string | null {
    const id: unknown = object?.userData.structureId;
    return typeof id === 'string' ? id : null;
  }

  layerOf(id: string): LayerKey {
    return this.entries.get(id)?.layer ?? UNASSIGNED;
  }

  presentLayers(): LayerKey[] {
    const layers = new Set<LayerKey>(this.ids().map((id) => this.layerOf(id)));
    if (this.context.length > 0) layers.add(UNASSIGNED);
    return [...layers];
  }

  box(ids: Iterable<string>, onlyVisible = false): Box3 {
    const box = new Box3();
    for (const id of ids) {
      for (const mesh of this.meshesOf(id)) {
        if (!onlyVisible || mesh.visible) box.expandByObject(mesh);
      }
    }
    return box;
  }

  /** Lateralidad de la instancia (nodo) a la que pertenece una malla del modelo. */
  lateralityOf(mesh: Mesh): Laterality | null {
    const id = mesh.userData.structureId as string | undefined;
    if (!id) return null;
    return (
      (this.instances.get(id) ?? []).find((instance) => instance.meshes.includes(mesh))
        ?.laterality ?? null
    );
  }

  /** Centro y lado de cada instancia (nodo) de la estructura: las pares tienen dos. */
  instanceAnchors(id: string): InstanceAnchor[] {
    return (this.instances.get(id) ?? []).flatMap(({ meshes, laterality }) => {
      const box = new Box3();
      for (const mesh of meshes) box.expandByObject(mesh);
      return box.isEmpty() ? [] : [{ center: box.getCenter(new Vector3()), laterality }];
    });
  }

  /** Centro de cada instancia (nodo) de la estructura: las pares tienen dos. */
  instanceCenters(id: string): Vector3[] {
    return this.instanceAnchors(id).map((anchor) => anchor.center);
  }

  center(id: string): Vector3 | null {
    const box = this.box([id]);
    return box.isEmpty() ? null : box.getCenter(new Vector3());
  }
}
