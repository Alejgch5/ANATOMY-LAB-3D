import type { AssetManifest } from '@anatomy-lab/api-client';

import type { Layer } from './layers';

/** El manifiesto es el contrato de la API (GET /anatomy/assets/{id}/manifest/). */
export type ViewerManifest = AssetManifest;
export type ManifestNode = AssetManifest['nodes'][number];
export type ManifestFile = AssetManifest['asset']['files'][number];
export type Laterality = ManifestNode['laterality'];
export type TrilingualName = ManifestNode['name'];
export type Locale = 'es' | 'en';

/**
 * Convención de ejes (posición anatómica): Y+ superior, Z+ anterior y X+ izquierda del
 * sujeto (el sujeto mira hacia +Z). Ver docs/3D_ENGINE.md.
 */
export type CameraView = 'ANTERIOR' | 'POSTERIOR' | 'LEFT' | 'RIGHT' | 'SUPERIOR' | 'INFERIOR';
export type PlaneAxis = 'SAGITTAL' | 'CORONAL' | 'TRANSVERSE';

export interface PlaneSettings {
  enabled: boolean;
  /** Posición del corte dentro de la caja del modelo, de -1 a 1 (0 = centro). */
  position: number;
  /** Invierte la mitad que se conserva. */
  flipped: boolean;
}

export type RelationCategory = 'FUNCTIONAL' | 'STRUCTURAL' | 'TOPOGRAPHIC';

export interface RelatedItem {
  structureId: string;
  category: RelationCategory;
}

/** Estructura presente en el modelo cargado (una o varias mallas, p. ej., izquierda y derecha). */
export interface StructureEntry {
  id: string;
  code: string;
  name: TrilingualName;
  type: ManifestNode['type'];
  layer: Layer | null;
  lateralities: Laterality[];
  systems: string[];
  regions: string[];
  version: number;
  nodes: string[];
}

export type LabelsMode = 'none' | 'selection' | 'all';
export type IsolationMode = 'hide' | 'ghost';
