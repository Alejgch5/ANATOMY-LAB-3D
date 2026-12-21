/**
 * Datos FICTICIOS del atlas para las pruebas del frontend: fichas, relaciones, catálogos y
 * resultados de búsqueda con la forma exacta del contrato OpenAPI. No son anatomía real.
 */
import { ATLAS_IDS, related } from '@anatomy-lab/anatomy-domain/testing';
import type {
  AnatomicalAsset,
  AnatomicalRegion,
  AnatomicalSystem,
  StructureSummary,
} from '@anatomy-lab/api-client';

// Fichas y relaciones de prueba compartidas con la app móvil.
export {
  ATLAS_IDS,
  fictitious,
  makeCard,
  makeRelation,
  related,
} from '@anatomy-lab/anatomy-domain/testing';

export function makeSummary(id: string, overrides: Partial<StructureSummary> = {}) {
  const reference = related(id);
  return {
    id,
    code: reference.code,
    type: reference.type,
    layer: null,
    precision_level: 2,
    name: reference.name,
    systems: ['muscular'],
    regions: ['arm'],
    version: 1,
    is_fictitious: true,
    ...overrides,
  } satisfies StructureSummary;
}

export function page<T>(results: T[], next: string | null = null) {
  return { count: results.length, next, previous: null, results };
}

export const atlasSystems: AnatomicalSystem[] = [
  { code: 'skeletal', es: 'Sistema óseo', en: 'Skeletal system', count: 2 },
  { code: 'muscular', es: 'Sistema muscular', en: 'Muscular system', count: 4 },
  { code: 'lymphatic', es: 'Sistema linfático', en: 'Lymphatic system', count: 0 },
].map((item, index) => ({
  code: item.code,
  name: { es: item.es, en: item.en, la: '' },
  description: { es: `Descripción de ${item.es}.`, en: `${item.en} description.` },
  display_order: index + 1,
  structure_count: item.count,
}));

export const atlasRegions: AnatomicalRegion[] = [
  { code: 'upper-limb', es: 'Miembro superior', en: 'Upper limb', parent: null, own: 1, all: 5 },
  { code: 'arm', es: 'Brazo', en: 'Arm', parent: 'upper-limb', own: 4, all: 4 },
  { code: 'forearm', es: 'Antebrazo', en: 'Forearm', parent: 'upper-limb', own: 0, all: 0 },
  { code: 'head', es: 'Cabeza', en: 'Head', parent: null, own: 0, all: 0 },
].map((item, index) => ({
  code: item.code,
  name: { es: item.es, en: item.en, la: '' },
  description: { es: '', en: '' },
  display_order: index + 1,
  structure_count: item.own,
  total_structure_count: item.all,
  parent: item.parent,
}));

export function makeAsset(overrides: Partial<AnatomicalAsset> = {}): AnatomicalAsset {
  return {
    id: ATLAS_IDS.asset,
    title: '[FICTICIO] Modelo de ejemplo del brazo',
    type: 'MODEL_3D',
    alt_text: { es: '', en: '' },
    caption: { es: '', en: '' },
    region: 'arm',
    layer: null,
    version: '1.0.0',
    files: [
      {
        lod: 'HIGH',
        format: 'GLB',
        url: '/dev-assets/ficticio/brazo/v1/modelo-high.glb',
        size_bytes: 2048,
        checksum_sha256: '',
        compression: '',
      },
    ],
    provenance: {
      code: 'PRV-FIC',
      license: '[FICTICIO] Licencia de prueba',
      license_url: '',
      attribution: '[FICTICIO] Modelo de prueba sin valor anatómico.',
    },
    is_fictitious: true,
    ...overrides,
  };
}
