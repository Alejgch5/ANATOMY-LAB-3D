/**
 * Ficha anatómica por tipo de estructura (sección 7.4 del documento maestro).
 *
 * Convierte la ficha publicada y sus relaciones tipadas en las secciones de cada tipo
 * (origen, inserción, trayecto, territorio motor...). Las relaciones son la fuente de verdad
 * de lo que conecta dos estructuras (ADR 0014); los detalles por tipo aportan el resto.
 *
 * La correspondencia entre tipos de relación y secciones es una **propuesta** pendiente de
 * revisión anatómica (ADR 0022). Cada relación se muestra una sola vez: la primera sección
 * del perfil que la admite se la queda y las que no encajan en ninguna van a «Relaciones».
 */
import type {
  HierarchyNeighbour,
  LandmarkReference,
  StructureCard,
  StructureLandmark,
  StructureRelation,
  StructureType,
  VariantContent,
} from '@anatomy-lab/api-client';

import type { ChoiceGroup, LocalizedText } from '../text';

export type SectionId =
  // Músculos
  | 'origin'
  | 'insertion'
  | 'muscleAttachments'
  | 'action'
  | 'innervation'
  | 'supply'
  | 'compartment'
  | 'variants'
  // Nervios y plexos
  | 'roots'
  | 'course'
  | 'branches'
  | 'plexuses'
  | 'motorTerritory'
  | 'sensoryTerritory'
  | 'innervatedTerritory'
  | 'lesions'
  // Huesos
  | 'faces'
  | 'borders'
  | 'boneLandmarks'
  | 'joints'
  | 'attachments'
  // Articulaciones
  | 'jointType'
  | 'surfaces'
  | 'capsule'
  | 'ligaments'
  | 'axes'
  | 'movements'
  | 'stability'
  // Vasos
  | 'anastomoses'
  | 'suppliedTerritory'
  | 'tributaries'
  | 'drainage'
  | 'drainedTerritory'
  // Órganos y otros
  | 'location'
  | 'venousDrainage'
  | 'lymphaticDrainage'
  | 'attachedTo'
  | 'contents';

/** Valor de catálogo (se traduce con choiceName) o texto literal de la ficha. */
export type SectionValue =
  { kind: 'choice'; group: ChoiceGroup; value: string } | { kind: 'raw'; value: string };

export type LandmarkLike = StructureLandmark | LandmarkReference;

export interface CardSection {
  id: SectionId;
  text: LocalizedText | null;
  values: SectionValue[];
  relations: StructureRelation[];
  landmarks: LandmarkLike[];
  /** Vecinas de la jerarquía (padres o hijas) que pertenecen a la sección. */
  structures: HierarchyNeighbour[];
  variants: VariantContent[];
}

/** Dato breve de la cabecera de la ficha (tipo de fibras, forma del hueso...). */
export interface CardFact {
  id: 'fiberType' | 'boneShape' | 'ligamentType';
  value: SectionValue;
}

export interface CardModel {
  facts: CardFact[];
  /** Secciones del tipo, en el orden del documento maestro (también las vacías). */
  sections: CardSection[];
  /** Relaciones que no pertenecen a ninguna sección del tipo. */
  remaining: StructureRelation[];
  /** Jerarquía que no ha usado ninguna sección. */
  parents: HierarchyNeighbour[];
  children: HierarchyNeighbour[];
  /** La aplicación clínica ya aparece en una sección del tipo (p. ej., lesiones del nervio). */
  clinicalInSection: boolean;
}

interface RelationRule {
  /** Tipo de la relación vista desde esta estructura (canónico o inverso). */
  type: string;
  modality?: string;
  relatedTypes?: readonly StructureType[];
  excludeRelatedTypes?: readonly StructureType[];
}

interface SectionSpec {
  id: SectionId;
  relations?: readonly RelationRule[];
  text?: (card: StructureCard) => LocalizedText | null | undefined;
  values?: (card: StructureCard) => SectionValue[];
  landmarks?: (card: StructureCard) => readonly LandmarkLike[];
  /** Vecinas de la jerarquía que se muestran en la sección (sin ``types``, de cualquier tipo). */
  hierarchy?: { from: 'parents' | 'children' | 'both'; types?: readonly StructureType[] };
  variants?: boolean;
  clinical?: boolean;
}

const VASCULAR: readonly StructureType[] = ['VEIN', 'VESSEL', 'ARTERY'];

const rel = (type: string, extra: Omit<RelationRule, 'type'> = {}): RelationRule => ({
  type,
  ...extra,
});

function landmarksOfType(types: readonly string[], include: boolean) {
  return (card: StructureCard) =>
    card.landmarks.filter((landmark) => types.includes(landmark.type) === include);
}

const detailText =
  (field: 'action' | 'trajectory' | 'capsule' | 'axes' | 'movements' | 'stability' | 'location') =>
  (card: StructureCard) =>
    card.details?.[field] ?? null;

const course: SectionSpec = {
  id: 'course',
  text: detailText('trajectory'),
  relations: [rel('PASSES_THROUGH')],
};
const innervation: SectionSpec = { id: 'innervation', relations: [rel('INNERVATED_BY')] };
const supply: SectionSpec = { id: 'supply', relations: [rel('IRRIGATED_BY')] };
const faces: SectionSpec = { id: 'faces', landmarks: landmarksOfType(['FACE'], true) };
const borders: SectionSpec = { id: 'borders', landmarks: landmarksOfType(['BORDER'], true) };

const NERVE: readonly SectionSpec[] = [
  {
    id: 'origin',
    relations: [
      rel('ORIGINATES_FROM'),
      rel('CONTINUATION_OF'),
      rel('BRANCH_OF', { excludeRelatedTypes: ['PLEXUS'] }),
    ],
  },
  {
    id: 'roots',
    values: (card) => (card.details?.roots ? [{ kind: 'raw', value: card.details.roots }] : []),
  },
  course,
  { id: 'branches', relations: [rel('HAS_BRANCH')] },
  {
    id: 'plexuses',
    relations: [rel('BRANCH_OF', { relatedTypes: ['PLEXUS'] })],
    hierarchy: { from: 'parents', types: ['PLEXUS'] },
  },
  { id: 'motorTerritory', relations: [rel('INNERVATES', { modality: 'MOTOR' })] },
  { id: 'sensoryTerritory', relations: [rel('INNERVATES', { modality: 'SENSORY' })] },
  // Inervación sin calificador de fibras (FMA no lo distingue): lo que no es motor ni sensitivo.
  { id: 'innervatedTerritory', relations: [rel('INNERVATES', { modality: '' })] },
  { id: 'lesions', text: (card) => card.clinical_notes, clinical: true },
];

const VEIN: readonly SectionSpec[] = [
  { id: 'origin', relations: [rel('ORIGINATES_FROM'), rel('CONTINUATION_OF')] },
  {
    id: 'tributaries',
    relations: [rel('HAS_BRANCH'), rel('RECEIVES_DRAINAGE_FROM', { relatedTypes: VASCULAR })],
  },
  course,
  {
    id: 'drainage',
    relations: [rel('DRAINS_TO'), rel('CONTINUES_AS'), rel('BRANCH_OF')],
  },
  { id: 'drainedTerritory', relations: [rel('RECEIVES_DRAINAGE_FROM')] },
];

const ARTERY: readonly SectionSpec[] = [
  {
    id: 'origin',
    relations: [rel('ORIGINATES_FROM'), rel('BRANCH_OF'), rel('CONTINUATION_OF')],
  },
  course,
  { id: 'branches', relations: [rel('HAS_BRANCH')] },
  { id: 'anastomoses', relations: [rel('ANASTOMOSES_WITH')] },
  { id: 'suppliedTerritory', relations: [rel('SUPPLIES')] },
];

const ORGAN: readonly SectionSpec[] = [
  { id: 'location', text: detailText('location') },
  faces,
  borders,
  supply,
  { id: 'venousDrainage', relations: [rel('DRAINS_TO', { modality: 'VENOUS' })] },
  { id: 'lymphaticDrainage', relations: [rel('DRAINS_TO', { modality: 'LYMPHATIC' })] },
  innervation,
];

/** Perfil de secciones por tipo; los tipos sin perfil propio usan DEFAULT_PROFILE. */
const PROFILES: Partial<Record<StructureType, readonly SectionSpec[]>> = {
  MUSCLE: [
    { id: 'origin', relations: [rel('ORIGINATES_FROM')] },
    { id: 'insertion', relations: [rel('INSERTS_INTO')] },
    // Uniones sin precisar si son origen o inserción (attaches_to de FMA no lo distingue).
    { id: 'muscleAttachments', relations: [rel('ATTACHED_TO')] },
    { id: 'action', text: detailText('action') },
    innervation,
    supply,
    {
      id: 'compartment',
      relations: [rel('LOCATED_IN', { relatedTypes: ['COMPARTMENT'] })],
      hierarchy: { from: 'parents', types: ['COMPARTMENT'] },
    },
    { id: 'variants', variants: true },
  ],
  NERVE,
  PLEXUS: NERVE,
  GANGLION: NERVE,
  BONE: [
    faces,
    borders,
    { id: 'boneLandmarks', landmarks: landmarksOfType(['FACE', 'BORDER'], false) },
    {
      id: 'joints',
      relations: [rel('ARTICULATES_WITH')],
      hierarchy: { from: 'both', types: ['JOINT'] },
    },
    {
      id: 'attachments',
      relations: [rel('GIVES_ORIGIN_TO'), rel('RECEIVES_INSERTION_OF'), rel('HAS_ATTACHED')],
    },
  ],
  JOINT: [
    {
      id: 'jointType',
      values: (card) =>
        [
          card.details?.joint_class
            ? ({ kind: 'choice', group: 'jointClasses', value: card.details.joint_class } as const)
            : null,
          card.details?.synovial_subtype
            ? ({
                kind: 'choice',
                group: 'synovialSubtypes',
                value: card.details.synovial_subtype,
              } as const)
            : null,
        ].filter((value) => value !== null),
    },
    { id: 'surfaces', landmarks: (card) => card.details?.articular_surfaces ?? [] },
    { id: 'capsule', text: detailText('capsule') },
    {
      id: 'ligaments',
      relations: ['HAS_ATTACHED', 'ATTACHED_TO', 'CONTAINS', 'ADJACENT_TO'].map((type) =>
        rel(type, { relatedTypes: ['LIGAMENT'] }),
      ),
      hierarchy: { from: 'both', types: ['LIGAMENT'] },
    },
    { id: 'axes', text: detailText('axes') },
    { id: 'movements', text: detailText('movements') },
    { id: 'stability', text: detailText('stability') },
  ],
  ARTERY,
  VEIN,
  VESSEL: [...ARTERY, { id: 'drainage', relations: [rel('DRAINS_TO'), rel('CONTINUES_AS')] }],
  ORGAN,
  GLAND: ORGAN,
  LIGAMENT: [{ id: 'attachedTo', relations: [rel('ATTACHED_TO')] }],
  TENDON: [{ id: 'attachedTo', relations: [rel('ATTACHED_TO'), rel('INSERTS_INTO')] }],
  COMPARTMENT: [{ id: 'contents', relations: [rel('CONTAINS')], hierarchy: { from: 'children' } }],
  SPACE: [
    {
      id: 'contents',
      relations: [rel('CONTAINS'), rel('TRAVERSED_BY')],
      hierarchy: { from: 'children' },
    },
  ],
  LYMPH_NODE: [
    { id: 'drainedTerritory', relations: [rel('RECEIVES_DRAINAGE_FROM')] },
    { id: 'drainage', relations: [rel('DRAINS_TO')] },
  ],
};

const DEFAULT_PROFILE: readonly SectionSpec[] = [innervation, supply];

function matches(rule: RelationRule, relation: StructureRelation): boolean {
  const relatedType = relation.related_structure.type;
  return (
    rule.type === relation.type &&
    (rule.modality === undefined || rule.modality === (relation.modality ?? '')) &&
    (rule.relatedTypes === undefined || rule.relatedTypes.includes(relatedType)) &&
    !rule.excludeRelatedTypes?.includes(relatedType)
  );
}

function hasText(text: LocalizedText | null | undefined): text is LocalizedText {
  return Boolean(text && (text.es.trim() || text.en.trim()));
}

export function sectionIsEmpty(section: CardSection): boolean {
  return (
    !section.text &&
    section.values.length === 0 &&
    section.relations.length === 0 &&
    section.landmarks.length === 0 &&
    section.structures.length === 0 &&
    section.variants.length === 0
  );
}

function facts(card: StructureCard): CardFact[] {
  const details = card.details;
  const result: CardFact[] = [];
  if (details?.fiber_type) {
    result.push({
      id: 'fiberType',
      value: { kind: 'choice', group: 'fiberTypes', value: details.fiber_type },
    });
  }
  if (details?.bone_shape) {
    result.push({
      id: 'boneShape',
      value: { kind: 'choice', group: 'boneShapes', value: details.bone_shape },
    });
  }
  if (details?.ligament_type) {
    result.push({
      id: 'ligamentType',
      value: { kind: 'choice', group: 'ligamentTypes', value: details.ligament_type },
    });
  }
  return result;
}

/** Perfil de secciones de un tipo de estructura. */
export function profileOf(type: StructureType): readonly SectionId[] {
  return (PROFILES[type] ?? DEFAULT_PROFILE).map((spec) => spec.id);
}

/** Ficha por tipo: secciones, datos de cabecera, relaciones restantes y jerarquía libre. */
export function buildCardModel(
  card: StructureCard,
  relations: readonly StructureRelation[],
): CardModel {
  const specs = PROFILES[card.type] ?? DEFAULT_PROFILE;
  const used = new Set<string>();
  const usedNeighbours = new Set<string>();
  const inHierarchy = (spec: SectionSpec, neighbour: HierarchyNeighbour, parent: boolean) => {
    const hierarchy = spec.hierarchy;
    if (!hierarchy || hierarchy.from === (parent ? 'children' : 'parents')) return false;
    return hierarchy.types === undefined || hierarchy.types.includes(neighbour.type);
  };
  const neighbours = [
    ...card.parents.map((neighbour) => ({ neighbour, parent: true })),
    ...card.children.map((neighbour) => ({ neighbour, parent: false })),
  ];

  // Primero se reparten las relaciones en el orden del perfil (la primera regla gana).
  const claimed = new Map<SectionId, StructureRelation[]>();
  for (const spec of specs) {
    const own = relations.filter(
      (relation) =>
        !used.has(relation.id) && (spec.relations ?? []).some((rule) => matches(rule, relation)),
    );
    for (const relation of own) used.add(relation.id);
    claimed.set(spec.id, [...(claimed.get(spec.id) ?? []), ...own]);
  }

  const sections = specs.map((spec): CardSection => {
    const own = claimed.get(spec.id) ?? [];
    const relatedIds = new Set(own.map((relation) => relation.related_structure.id));
    const mine = neighbours
      .filter((item) => inHierarchy(spec, item.neighbour, item.parent))
      .map((item) => item.neighbour)
      .filter((neighbour) => !usedNeighbours.has(neighbour.id));
    // Una vecina ya presente como relación de la sección no se repite; en ambos casos deja
    // de aparecer en la jerarquía general de la ficha.
    for (const neighbour of mine) usedNeighbours.add(neighbour.id);
    const structures = mine.filter((neighbour) => !relatedIds.has(neighbour.id));
    const text = spec.text?.(card);
    return {
      id: spec.id,
      text: hasText(text) ? text : null,
      values: spec.values?.(card) ?? [],
      relations: own,
      landmarks: [...(spec.landmarks?.(card) ?? [])],
      structures,
      variants: spec.variants ? card.variants : [],
    };
  });

  return {
    facts: facts(card),
    sections,
    remaining: relations.filter((relation) => !used.has(relation.id)),
    parents: card.parents.filter((parent) => !usedNeighbours.has(parent.id)),
    children: card.children.filter((child) => !usedNeighbours.has(child.id)),
    clinicalInSection: specs.some((spec) => spec.clinical === true),
  };
}

export type RelationCategory = StructureRelation['category'];

export interface RelationGroup {
  category: RelationCategory;
  /** Grupos por tipo de relación, con su etiqueta en ambos idiomas. */
  types: { type: string; label: LocalizedText; relations: StructureRelation[] }[];
}

const CATEGORY_ORDER: readonly RelationCategory[] = ['FUNCTIONAL', 'STRUCTURAL', 'TOPOGRAPHIC'];

/** Agrupa relaciones por categoría y tipo, conservando el orden que da la API. */
export function groupRelations(relations: readonly StructureRelation[]): RelationGroup[] {
  return CATEGORY_ORDER.map((category) => {
    const types: RelationGroup['types'] = [];
    for (const relation of relations) {
      if (relation.category !== category) continue;
      const group = types.find((item) => item.type === relation.type);
      if (group) group.relations.push(relation);
      else types.push({ type: relation.type, label: relation.label, relations: [relation] });
    }
    return { category, types };
  }).filter((group) => group.types.length > 0);
}

/** Tipos cuyo recorrido se puede seguir en el modelo 3D (nervios y vasos). */
export const COURSE_TYPES: readonly StructureType[] = [
  'NERVE',
  'PLEXUS',
  'ARTERY',
  'VEIN',
  'VESSEL',
];
