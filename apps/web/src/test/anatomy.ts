/**
 * Datos FICTICIOS del atlas para las pruebas del frontend: fichas, relaciones, catálogos y
 * resultados de búsqueda con la forma exacta del contrato OpenAPI. No son anatomía real.
 */
import type {
  AnatomicalAsset,
  AnatomicalRegion,
  AnatomicalSystem,
  RelatedStructure,
  StructureCard,
  StructureRelation,
  StructureSummary,
  StructureType,
} from '@anatomy-lab/api-client';

export const ATLAS_IDS = {
  muscle: '10000000-0000-4000-8000-000000000001',
  muscleB: '10000000-0000-4000-8000-000000000002',
  nerve: '10000000-0000-4000-8000-000000000003',
  boneA: '10000000-0000-4000-8000-000000000004',
  boneB: '10000000-0000-4000-8000-000000000005',
  artery: '10000000-0000-4000-8000-000000000006',
  plexus: '10000000-0000-4000-8000-000000000007',
  compartment: '10000000-0000-4000-8000-000000000008',
  skin: '10000000-0000-4000-8000-000000000009',
  asset: '20000000-0000-4000-8000-000000000001',
} as const;

const NAMES: Record<string, { es: string; en: string; type: StructureType }> = {
  [ATLAS_IDS.muscle]: { es: 'Músculo de ejemplo A', en: 'Example muscle A', type: 'MUSCLE' },
  [ATLAS_IDS.muscleB]: { es: 'Músculo de ejemplo B', en: 'Example muscle B', type: 'MUSCLE' },
  [ATLAS_IDS.nerve]: { es: 'Nervio de ejemplo', en: 'Example nerve', type: 'NERVE' },
  [ATLAS_IDS.boneA]: { es: 'Hueso de ejemplo A', en: 'Example bone A', type: 'BONE' },
  [ATLAS_IDS.boneB]: { es: 'Hueso de ejemplo B', en: 'Example bone B', type: 'BONE' },
  [ATLAS_IDS.artery]: { es: 'Arteria de ejemplo', en: 'Example artery', type: 'ARTERY' },
  [ATLAS_IDS.plexus]: { es: 'Plexo de ejemplo', en: 'Example plexus', type: 'PLEXUS' },
  [ATLAS_IDS.compartment]: {
    es: 'Compartimento de ejemplo',
    en: 'Example compartment',
    type: 'COMPARTMENT',
  },
  [ATLAS_IDS.skin]: { es: 'Piel de ejemplo', en: 'Example skin', type: 'TISSUE' },
};

export function fictitious(es: string, en = es): { es: string; en: string } {
  return { es: `[FICTICIO] ${es}`, en: `[FICTITIOUS] ${en}` };
}

/** Referencia a una estructura ficticia conocida (o a una inventada para la prueba). */
export function related(id: string): RelatedStructure {
  const known = NAMES[id] ?? { es: `Estructura ${id.slice(-4)}`, en: 'Structure', type: 'TISSUE' };
  return {
    id,
    code: `FIC-${id.slice(-3)}`,
    type: known.type,
    name: { ...fictitious(known.es, known.en), la: '' },
  };
}

let relationSequence = 0;

export function makeRelation(
  type: string,
  relatedId: string,
  overrides: Partial<StructureRelation> = {},
): StructureRelation {
  relationSequence += 1;
  return {
    id: `30000000-0000-4000-8000-${String(relationSequence).padStart(12, '0')}`,
    type,
    canonical_type: type,
    direction: 'outgoing',
    category: 'FUNCTIONAL',
    label: { es: type.toLowerCase(), en: type.toLowerCase() },
    related_structure: related(relatedId),
    modality: null,
    structure_landmark: null,
    related_landmark: null,
    context: { region: null, note: { es: '', en: '' } },
    description: { es: '', en: '' },
    citations: [],
    version: 1,
    is_fictitious: true,
    academic_review: { status: 'NOT_APPLICABLE', reviewed_at: null },
    ...overrides,
  };
}

const source = {
  id: '40000000-0000-4000-8000-000000000001',
  type: 'BOOK',
  citation: 'Autoría Ficticia (2026). [FICTICIO] Manual de ejemplo para desarrollo.',
  title: '[FICTICIO] Manual de ejemplo para desarrollo',
  authors: 'Autoría Ficticia',
  year: 2026,
  doi: '',
  pmid: '',
  isbn: '',
  url: 'https://example.com/manual-ficticio',
  is_fictitious: true,
};

export function makeCard(id: string, overrides: Partial<StructureCard> = {}): StructureCard {
  const known = NAMES[id] ?? { es: 'Estructura', en: 'Structure', type: 'TISSUE' as const };
  const name = fictitious(known.es, known.en);
  const names = (preferred: string) => ({
    preferred,
    synonyms: [],
    eponyms: [],
    abbreviations: [],
    obsolete: [],
  });
  return {
    id,
    code: `FIC-${id.slice(-3)}`,
    version: 1,
    type: known.type,
    layer: null,
    precision_level: 2,
    names: { es: names(name.es), en: names(name.en), la: names('') },
    terminology: [],
    description: fictitious(`${known.es}: descripción de prueba.`),
    function: fictitious('Función de ejemplo.'),
    clinical_notes: fictitious('Aplicación clínica de ejemplo.'),
    systems: [{ code: 'muscular', is_primary: true }],
    regions: [{ code: 'arm', is_primary: true }],
    parents: [],
    children: [],
    details: null,
    landmarks: [],
    variants: [],
    external_ids: [],
    citations: [
      { source, scope: 'structure', locator: 'p. 1', landmark_id: null, variant_id: null },
    ],
    is_fictitious: true,
    academic_review: { status: 'NOT_APPLICABLE', reviewed_at: null },
    published_at: '2026-12-08T10:00:00Z',
    ...overrides,
  } satisfies StructureCard;
}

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
