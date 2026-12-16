import { describe, expect, it } from 'vitest';

import { ATLAS_IDS, fictitious, makeCard, makeRelation, related } from '../../../test/anatomy';
import {
  buildCardModel,
  type CardModel,
  type CardSection,
  groupRelations,
  profileOf,
  type SectionId,
  sectionIsEmpty,
} from './sections';

function section(model: CardModel, id: SectionId): CardSection {
  const found = model.sections.find((item) => item.id === id);
  if (!found) throw new Error(`Falta la sección ${id}`);
  return found;
}

const names = (items: readonly { related_structure: { id: string } }[]) =>
  items.map((item) => item.related_structure.id);

const landmark = (type: string, name: string) => ({
  id: `50000000-0000-4000-8000-${name.length.toString().padStart(12, '0')}`,
  type: type as 'FACE',
  name: { ...fictitious(name), la: '' },
  description: { es: '', en: '' },
  is_palpable: null,
});

describe('ficha por tipo (sección 7.4)', () => {
  it('sigue el orden del documento maestro en cada tipo', () => {
    expect(profileOf('MUSCLE')).toEqual([
      'origin',
      'insertion',
      'muscleAttachments',
      'action',
      'innervation',
      'supply',
      'compartment',
      'variants',
    ]);
    expect(profileOf('NERVE')).toEqual([
      'origin',
      'roots',
      'course',
      'branches',
      'plexuses',
      'motorTerritory',
      'sensoryTerritory',
      'innervatedTerritory',
      'lesions',
    ]);
    expect(profileOf('BONE')).toEqual([
      'faces',
      'borders',
      'boneLandmarks',
      'joints',
      'attachments',
    ]);
    expect(profileOf('JOINT')).toEqual([
      'jointType',
      'surfaces',
      'capsule',
      'ligaments',
      'axes',
      'movements',
      'stability',
    ]);
    expect(profileOf('ARTERY')).toEqual([
      'origin',
      'course',
      'branches',
      'anastomoses',
      'suppliedTerritory',
    ]);
    expect(profileOf('VEIN')).toEqual([
      'origin',
      'tributaries',
      'course',
      'drainage',
      'drainedTerritory',
    ]);
    expect(profileOf('ORGAN')).toEqual([
      'location',
      'faces',
      'borders',
      'supply',
      'venousDrainage',
      'lymphaticDrainage',
      'innervation',
    ]);
    // Tipos sin perfil propio: inervación e irrigación.
    expect(profileOf('TISSUE')).toEqual(['innervation', 'supply']);
  });

  it('músculo: origen e inserción con su accidente, inervación, irrigación y compartimento', () => {
    const origin = makeRelation('ORIGINATES_FROM', ATLAS_IDS.boneA, {
      category: 'STRUCTURAL',
      related_landmark: { id: 'l1', type: 'PROCESS', name: { es: 'Accidente', en: '', la: '' } },
    });
    const insertion = makeRelation('INSERTS_INTO', ATLAS_IDS.boneB, { category: 'STRUCTURAL' });
    const innervated = makeRelation('INNERVATED_BY', ATLAS_IDS.nerve, { modality: 'MOTOR' });
    const irrigated = makeRelation('IRRIGATED_BY', ATLAS_IDS.artery);
    const located = makeRelation('LOCATED_IN', ATLAS_IDS.compartment, { category: 'TOPOGRAPHIC' });
    const deep = makeRelation('DEEP_TO', ATLAS_IDS.skin, { category: 'TOPOGRAPHIC' });
    const card = makeCard(ATLAS_IDS.muscle, {
      details: { kind: 'muscle', action: fictitious('Acción de ejemplo A.') },
      parents: [{ ...related(ATLAS_IDS.compartment), hierarchy_type: 'PART_OF' }],
      variants: [
        {
          id: 'v1',
          title: fictitious('Variante de ejemplo'),
          description: fictitious('Descripción.'),
          prevalence_percent: null,
          clinical_significance: { es: '', en: '' },
        },
      ],
    });

    const model = buildCardModel(card, [origin, insertion, innervated, irrigated, located, deep]);

    expect(section(model, 'origin').relations).toEqual([origin]);
    expect(section(model, 'insertion').relations).toEqual([insertion]);
    expect(section(model, 'action').text?.es).toBe('[FICTICIO] Acción de ejemplo A.');
    expect(section(model, 'innervation').relations).toEqual([innervated]);
    expect(section(model, 'supply').relations).toEqual([irrigated]);
    // El compartimento llega como relación y como padre en la jerarquía: aparece una vez.
    expect(section(model, 'compartment').relations).toEqual([located]);
    expect(section(model, 'compartment').structures).toEqual([]);
    expect(model.parents).toEqual([]);
    expect(section(model, 'variants').variants).toHaveLength(1);
    // Lo que no es de ninguna sección del tipo queda en «Relaciones».
    expect(model.remaining).toEqual([deep]);
    expect(model.clinicalInSection).toBe(false);
  });

  it('nervio: raíces, trayecto, plexos y territorios motor y sensitivo', () => {
    const motorA = makeRelation('INNERVATES', ATLAS_IDS.muscle, { modality: 'MOTOR' });
    const motorB = makeRelation('INNERVATES', ATLAS_IDS.muscleB, { modality: 'MOTOR' });
    const sensory = makeRelation('INNERVATES', ATLAS_IDS.skin, { modality: 'SENSORY' });
    const plexus = makeRelation('BRANCH_OF', ATLAS_IDS.plexus, { category: 'STRUCTURAL' });
    const parentNerve = makeRelation('BRANCH_OF', ATLAS_IDS.artery, { category: 'STRUCTURAL' });
    const autonomic = makeRelation('INNERVATES', ATLAS_IDS.boneA, { modality: 'SYMPATHETIC' });
    const card = makeCard(ATLAS_IDS.nerve, {
      details: {
        kind: 'nerve',
        roots: '[FICTICIO] R1-R2',
        fiber_type: 'MIXED',
        trajectory: fictitious('Trayecto de ejemplo.'),
      },
    });

    const model = buildCardModel(card, [motorA, motorB, sensory, plexus, parentNerve, autonomic]);

    expect(model.facts).toEqual([
      { id: 'fiberType', value: { kind: 'choice', group: 'fiberTypes', value: 'MIXED' } },
    ]);
    expect(section(model, 'roots').values).toEqual([{ kind: 'raw', value: '[FICTICIO] R1-R2' }]);
    expect(section(model, 'course').text?.en).toBe('[FICTITIOUS] Trayecto de ejemplo.');
    expect(names(section(model, 'motorTerritory').relations)).toEqual([
      ATLAS_IDS.muscle,
      ATLAS_IDS.muscleB,
    ]);
    expect(section(model, 'sensoryTerritory').relations).toEqual([sensory]);
    expect(section(model, 'plexuses').relations).toEqual([plexus]);
    // Una rama de algo que no es un plexo es el origen del nervio.
    expect(section(model, 'origin').relations).toEqual([parentNerve]);
    expect(section(model, 'lesions').text?.es).toBe('[FICTICIO] Aplicación clínica de ejemplo.');
    expect(model.clinicalInSection).toBe(true);
    expect(model.remaining).toEqual([autonomic]);
  });

  it('nervio y músculo: inervación y uniones sin calificar (como las de FMA)', () => {
    const unqualified = makeRelation('INNERVATES', ATLAS_IDS.muscle);
    const nerve = buildCardModel(makeCard(ATLAS_IDS.nerve), [unqualified]);
    expect(section(nerve, 'innervatedTerritory').relations).toEqual([unqualified]);
    expect(section(nerve, 'motorTerritory').relations).toEqual([]);

    const attached = makeRelation('ATTACHED_TO', ATLAS_IDS.boneA, { category: 'STRUCTURAL' });
    const muscle = buildCardModel(makeCard(ATLAS_IDS.muscle), [attached]);
    expect(section(muscle, 'muscleAttachments').relations).toEqual([attached]);
    expect(muscle.remaining).toEqual([]);
  });

  it('hueso: caras, bordes, accidentes, articulaciones e inserciones', () => {
    const articulates = makeRelation('ARTICULATES_WITH', ATLAS_IDS.boneB, {
      direction: 'symmetric',
      category: 'STRUCTURAL',
    });
    const origin = makeRelation('GIVES_ORIGIN_TO', ATLAS_IDS.muscle, { direction: 'incoming' });
    const card = makeCard(ATLAS_IDS.boneA, {
      details: { kind: 'bone', bone_shape: 'LONG' },
      landmarks: [
        landmark('FACE', 'Cara'),
        landmark('BORDER', 'Borde largo'),
        landmark('PROCESS', 'Accidente de ejemplo'),
      ],
      parents: [{ ...related(ATLAS_IDS.compartment), type: 'JOINT', hierarchy_type: 'PART_OF' }],
    });

    const model = buildCardModel(card, [articulates, origin]);

    expect(model.facts[0]?.id).toBe('boneShape');
    expect(section(model, 'faces').landmarks.map((item) => item.type)).toEqual(['FACE']);
    expect(section(model, 'borders').landmarks.map((item) => item.type)).toEqual(['BORDER']);
    expect(section(model, 'boneLandmarks').landmarks.map((item) => item.type)).toEqual(['PROCESS']);
    expect(section(model, 'joints').relations).toEqual([articulates]);
    expect(section(model, 'joints').structures.map((item) => item.type)).toEqual(['JOINT']);
    expect(section(model, 'attachments').relations).toEqual([origin]);
    expect(model.remaining).toEqual([]);
  });

  it('articulación: tipo, superficies, cápsula, ligamentos, ejes, movimientos y estabilidad', () => {
    const ligament = makeRelation('HAS_ATTACHED', ATLAS_IDS.skin, {
      related_structure: { ...related(ATLAS_IDS.skin), type: 'LIGAMENT' },
    });
    const card = makeCard(ATLAS_IDS.boneA, {
      type: 'JOINT',
      details: {
        kind: 'joint',
        joint_class: 'SYNOVIAL',
        synovial_subtype: 'HINGE',
        capsule: fictitious('Cápsula.'),
        axes: fictitious('Eje.'),
        movements: fictitious('Movimientos.'),
        stability: { es: '', en: '' },
        articular_surfaces: [
          { id: 's1', type: 'ARTICULAR_SURFACE', name: { es: 'Superficie', en: '', la: '' } },
        ],
      },
    });

    const model = buildCardModel(card, [ligament]);

    expect(section(model, 'jointType').values).toEqual([
      { kind: 'choice', group: 'jointClasses', value: 'SYNOVIAL' },
      { kind: 'choice', group: 'synovialSubtypes', value: 'HINGE' },
    ]);
    expect(section(model, 'surfaces').landmarks).toHaveLength(1);
    expect(section(model, 'capsule').text?.es).toBe('[FICTICIO] Cápsula.');
    expect(section(model, 'ligaments').relations).toEqual([ligament]);
    // Un texto vacío en los dos idiomas cuenta como sección sin datos.
    expect(section(model, 'stability').text).toBeNull();
    expect(sectionIsEmpty(section(model, 'stability'))).toBe(true);
    expect(sectionIsEmpty(section(model, 'axes'))).toBe(false);
  });

  it('vasos: territorio irrigado de la arteria; afluentes, drenaje y territorio de la vena', () => {
    const supplies = makeRelation('SUPPLIES', ATLAS_IDS.muscle);
    const artery = buildCardModel(
      makeCard(ATLAS_IDS.artery, {
        details: { kind: 'vessel', trajectory: fictitious('Trayecto.') },
      }),
      [supplies],
    );
    expect(section(artery, 'suppliedTerritory').relations).toEqual([supplies]);
    expect(section(artery, 'course').text?.es).toBe('[FICTICIO] Trayecto.');

    const tributary = makeRelation('RECEIVES_DRAINAGE_FROM', ATLAS_IDS.artery, {
      related_structure: { ...related(ATLAS_IDS.artery), type: 'VEIN' },
    });
    const territory = makeRelation('RECEIVES_DRAINAGE_FROM', ATLAS_IDS.muscle);
    const drains = makeRelation('DRAINS_TO', ATLAS_IDS.artery);
    const vein = buildCardModel(makeCard(ATLAS_IDS.artery, { type: 'VEIN' }), [
      tributary,
      territory,
      drains,
    ]);
    expect(section(vein, 'tributaries').relations).toEqual([tributary]);
    expect(section(vein, 'drainedTerritory').relations).toEqual([territory]);
    expect(section(vein, 'drainage').relations).toEqual([drains]);
  });

  it('órgano: ubicación y drenaje venoso y linfático por separado', () => {
    const venous = makeRelation('DRAINS_TO', ATLAS_IDS.artery, { modality: 'VENOUS' });
    const lymphatic = makeRelation('DRAINS_TO', ATLAS_IDS.skin, { modality: 'LYMPHATIC' });
    const model = buildCardModel(
      makeCard(ATLAS_IDS.skin, {
        type: 'ORGAN',
        details: { kind: 'organ', location: fictitious('Ubicación.') },
      }),
      [venous, lymphatic],
    );
    expect(section(model, 'location').text?.es).toBe('[FICTICIO] Ubicación.');
    expect(section(model, 'venousDrainage').relations).toEqual([venous]);
    expect(section(model, 'lymphaticDrainage').relations).toEqual([lymphatic]);
  });

  it('compartimento: su contenido sale de las relaciones y de la jerarquía sin repetir', () => {
    const contains = makeRelation('CONTAINS', ATLAS_IDS.muscle, { category: 'TOPOGRAPHIC' });
    const model = buildCardModel(
      makeCard(ATLAS_IDS.compartment, {
        children: [
          { ...related(ATLAS_IDS.muscle), hierarchy_type: 'PART_OF' },
          { ...related(ATLAS_IDS.muscleB), hierarchy_type: 'PART_OF' },
        ],
      }),
      [contains],
    );
    expect(section(model, 'contents').relations).toEqual([contains]);
    expect(section(model, 'contents').structures.map((item) => item.id)).toEqual([
      ATLAS_IDS.muscleB,
    ]);
    expect(model.children).toEqual([]);
  });

  it('agrupa las relaciones restantes por categoría y tipo', () => {
    const relations = [
      makeRelation('ADJACENT_TO', ATLAS_IDS.artery, { category: 'TOPOGRAPHIC' }),
      makeRelation('DRAINS_TO', ATLAS_IDS.artery),
      makeRelation('ADJACENT_TO', ATLAS_IDS.skin, { category: 'TOPOGRAPHIC' }),
    ];
    const groups = groupRelations(relations);
    expect(groups.map((group) => group.category)).toEqual(['FUNCTIONAL', 'TOPOGRAPHIC']);
    expect(groups[1]?.types).toHaveLength(1);
    expect(groups[1]?.types[0]?.relations).toHaveLength(2);
  });
});
