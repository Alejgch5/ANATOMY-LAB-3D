import {
  Box3,
  type Line,
  type LineBasicMaterial,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  Plane,
  Vector2,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import { UNASSIGNED } from '../src/layers';
import { AnnotationManager } from '../src/managers/AnnotationManager';
import { DissectionController } from '../src/managers/DissectionController';
import {
  COMPARE_STYLES,
  HighlightManager,
  HOVER_STYLE,
  RELATED_STYLES,
  SELECTED_STYLE,
} from '../src/managers/HighlightManager';
import { ModelRegistry } from '../src/managers/ModelRegistry';
import { RaycastManager } from '../src/managers/RaycastManager';
import { guideSegments, RelationshipRenderer } from '../src/managers/RelationshipRenderer';
import { SelectionManager } from '../src/managers/SelectionManager';
import { GHOST_OPACITY, TransparencyController } from '../src/managers/TransparencyController';
import { VisibilityController } from '../src/managers/VisibilityController';
import { MaterialStates } from '../src/materials';
import { IDS, makeCamera, makeManifest, makeModel } from './helpers';

function setup() {
  const model = makeModel();
  const registry = new ModelRegistry();
  registry.build(makeManifest(), model);
  const materials = new MaterialStates();
  for (const id of registry.ids()) materials.register(id, registry.meshesOf(id));
  materials.registerContext(registry.contextMeshes());
  const transparency = new TransparencyController(registry, materials);
  const visibility = new VisibilityController(registry, transparency);
  const firstMesh = (id: string) => {
    const mesh = registry.meshesOf(id)[0];
    if (!mesh) throw new Error(`sin malla para ${id}`);
    return mesh;
  };
  const context = () => {
    const mesh = registry.contextMeshes()[0];
    if (!mesh) throw new Error('sin contexto');
    return mesh;
  };
  return { model, registry, materials, transparency, visibility, firstMesh, context };
}

function expectVector(vector: Vector3, expected: [number, number, number]) {
  expect(vector.x).toBeCloseTo(expected[0]);
  expect(vector.y).toBeCloseTo(expected[1]);
  expect(vector.z).toBeCloseTo(expected[2]);
}

describe('TransparencyController', () => {
  it('multiplica la opacidad de estructura, capa y modo fantasma', () => {
    const { transparency, firstMesh } = setup();
    const opacity = (id: string) => (firstMesh(id).material as MeshStandardMaterial).opacity;
    transparency.setStructureOpacity(IDS.muscle, 0.5);
    transparency.setLayerOpacity('MUSCLES', 0.5);
    expect(transparency.effectiveOpacity(IDS.muscle)).toBeCloseTo(0.25);
    expect(opacity(IDS.muscle)).toBeCloseTo(0.25);
    expect(transparency.layerOpacityOf('MUSCLES')).toBe(0.5);
    expect(transparency.layerOpacityOf('SKIN')).toBe(1);
    transparency.setGhosted([IDS.skin]);
    expect(transparency.isGhosted(IDS.skin)).toBe(true);
    expect(opacity(IDS.skin)).toBeCloseTo(GHOST_OPACITY);
    transparency.setGhosted([]);
    expect(opacity(IDS.skin)).toBe(1);
    transparency.setStructureOpacity(IDS.bone, -1);
    expect(transparency.effectiveOpacity(IDS.bone)).toBe(0);
    transparency.reset();
    expect(transparency.effectiveOpacity(IDS.muscle)).toBe(1);
  });

  it('la capa sin asignar controla la opacidad del contexto', () => {
    const { transparency, context } = setup();
    transparency.setLayerOpacity(UNASSIGNED, 0.3);
    expect(transparency.contextOpacity()).toBeCloseTo(0.3);
    expect((context().material as MeshBasicMaterial).opacity).toBeCloseTo(0.3);
  });
});

describe('VisibilityController', () => {
  it('oculta y muestra sin modificar la geometría', () => {
    const { visibility, firstMesh } = setup();
    const position = firstMesh(IDS.skin).geometry.getAttribute('position');
    const count = position.count;
    visibility.hide([IDS.skin]);
    expect(firstMesh(IDS.skin).visible).toBe(false);
    expect(firstMesh(IDS.skin).geometry.getAttribute('position').count).toBe(count);
    expect(visibility.hiddenIds).toEqual([IDS.skin]);
    expect(visibility.hiddenReason(IDS.skin)).toBe('hidden');
    visibility.show([IDS.skin]);
    expect(visibility.isStructureVisible(IDS.skin)).toBe(true);
    expect(visibility.hiddenReason(IDS.skin)).toBeNull();
  });

  it('aísla ocultando el resto o en modo fantasma', () => {
    const { transparency, visibility, context } = setup();
    visibility.isolate([IDS.bone]);
    expect(visibility.isolatedIds).toEqual([IDS.bone]);
    expect(visibility.isolationMode).toBe('hide');
    expect(visibility.hiddenReason(IDS.muscle)).toBe('isolation');
    expect(context().visible).toBe(false);
    visibility.isolate([IDS.bone], 'ghost');
    expect(visibility.isStructureVisible(IDS.muscle)).toBe(true);
    expect(transparency.isGhosted(IDS.muscle)).toBe(true);
    expect(transparency.isGhosted(IDS.bone)).toBe(false);
    visibility.clearIsolation();
    expect(transparency.isGhosted(IDS.muscle)).toBe(false);
    expect(context().visible).toBe(true);
    visibility.isolate([]);
    expect(visibility.isolatedIds).toBeNull();
    expect(visibility.isolationMode).toBe('hide');
  });

  it('capas, disección y filtros por sistema y región', () => {
    const { visibility, context } = setup();
    visibility.setLayerVisible('SKIN', false);
    expect(visibility.isLayerVisible('SKIN')).toBe(false);
    expect(visibility.hiddenReason(IDS.skin)).toBe('layer');
    visibility.setLayerVisible('SKIN', true);
    visibility.setDissected(['SKIN']);
    expect(visibility.isDissected('SKIN')).toBe(true);
    expect(visibility.hiddenReason(IDS.skin)).toBe('dissected');
    visibility.setDissected([UNASSIGNED]);
    expect(context().visible).toBe(false);
    visibility.setDissected([]);
    visibility.setLayerVisible(UNASSIGNED, false);
    expect(context().visible).toBe(false);
    visibility.setFilter({ system: 'esqueletico' });
    expect(visibility.currentFilter).toEqual({ system: 'esqueletico' });
    expect(visibility.isStructureVisible(IDS.bone)).toBe(true);
    expect(visibility.hiddenReason(IDS.muscle)).toBe('filter');
    visibility.setFilter({ region: 'pierna' });
    expect(visibility.isStructureVisible(IDS.bone)).toBe(false);
    expect(visibility.isStructureVisible('desconocida')).toBe(false);
    visibility.showAll();
    expect(visibility.isStructureVisible(IDS.muscle)).toBe(true);
    visibility.hide([IDS.bone]);
    visibility.reset();
    expect(visibility.hiddenIds).toEqual([]);
    expect(visibility.isLayerVisible(UNASSIGNED)).toBe(true);
  });
});

describe('HighlightManager', () => {
  it('prioriza selección, comparación, puntero y relacionadas', () => {
    const { materials, firstMesh } = setup();
    const highlight = new HighlightManager(materials);
    const emissive = (id: string) =>
      (firstMesh(id).material as MeshStandardMaterial).emissive.getHexString();
    highlight.setRelated(
      new Map([
        [IDS.skin, 'TOPOGRAPHIC'],
        [IDS.bone, 'FUNCTIONAL'],
      ]),
    );
    highlight.setHovered(IDS.bone);
    highlight.setSelection([IDS.muscle, IDS.skin]);
    expect(highlight.styleFor(IDS.muscle)).toBe(SELECTED_STYLE);
    expect(highlight.styleFor(IDS.skin)).toBe(COMPARE_STYLES[0]);
    expect(highlight.styleFor(IDS.bone)).toBe(HOVER_STYLE);
    highlight.setHovered(IDS.bone);
    highlight.setHovered(null);
    expect(highlight.styleFor(IDS.bone)).toBe(RELATED_STYLES.FUNCTIONAL);
    expect(emissive(IDS.muscle)).toBe(SELECTED_STYLE.color.slice(1));
    highlight.setSelection([]);
    highlight.setRelated(new Map());
    expect(emissive(IDS.muscle)).toBe('000000');
    expect(emissive(IDS.bone)).toBe('000000');
    expect(highlight.styleFor('otra')).toBeNull();
    highlight.reset();
    expect(highlight.styleFor(IDS.muscle)).toBeNull();
  });

  it('reutiliza los colores de comparación', () => {
    const highlight = new HighlightManager(new MaterialStates());
    highlight.setSelection(['a', 'b', 'c', 'd', 'e']);
    expect(highlight.styleFor('e')).toBe(COMPARE_STYLES[0]);
  });
});

describe('SelectionManager', () => {
  it('selección simple, aditiva y con límite', () => {
    const onChange = vi.fn();
    const selection = new SelectionManager(onChange, 3);
    selection.select('a');
    expect(selection.primary).toBe('a');
    selection.select('b', true);
    selection.select('c', true);
    selection.select('d', true);
    expect(selection.selection).toEqual(['b', 'c', 'd']);
    selection.select('c', true);
    expect(selection.selection).toEqual(['b', 'd']);
    expect(selection.has('d')).toBe(true);
    selection.select('d');
    expect(selection.selection).toEqual(['d']);
    const calls = onChange.mock.calls.length;
    selection.set(['d', 'd']);
    expect(onChange.mock.calls.length).toBe(calls); // sin cambios no avisa
    selection.select(null);
    expect(selection.primary).toBeNull();
    selection.set(['x', 'y', 'z', 'w']);
    expect(selection.selection).toEqual(['x', 'y', 'z']);
    selection.clear();
    expect(selection.selection).toEqual([]);
    expect(new SelectionManager(() => undefined).maxSelection).toBe(4);
  });
});

describe('ModelRegistry: lateralidad de cada malla', () => {
  it('cada malla sabe de qué instancia (nodo) y lado es', () => {
    const { registry, firstMesh, context } = setup();
    const [left, right] = registry.meshesOf(IDS.muscle);
    if (!left || !right) throw new Error('el músculo ficticio es par');
    expect(registry.lateralityOf(left)).toBe('LEFT');
    expect(registry.lateralityOf(right)).toBe('RIGHT');
    expect(registry.lateralityOf(firstMesh(IDS.bone))).toBe('NOT_APPLICABLE');
    expect(registry.lateralityOf(context())).toBeNull();
  });
});

describe('RaycastManager', () => {
  const center = new Vector2(0, 0);

  function pickSetup() {
    const context = setup();
    const planes: Plane[] = [];
    const raycast = new RaycastManager(context.registry, context.transparency, () => planes);
    return { ...context, planes, raycast, camera: makeCamera() };
  }

  it('devuelve la estructura visible más cercana', () => {
    const { raycast, camera, visibility } = pickSetup();
    expect(raycast.pick(center, camera)?.structureId).toBe(IDS.skin);
    visibility.hide([IDS.skin]);
    const hit = raycast.pick(center, camera);
    expect(hit?.structureId).toBe(IDS.bone);
    expect(hit?.mesh.name).toBe('bone_example_shaft');
    expect(hit?.distance).toBeCloseTo(4.9);
    expect(raycast.pick(new Vector2(0.99, 0.99), camera)).toBeNull();
  });

  it('ignora las ocultas por un antecesor, las fantasma y las casi transparentes', () => {
    const { raycast, camera, model, transparency, visibility } = pickSetup();
    visibility.hide([IDS.skin]);
    const bone = model.getObjectByName('bone_example');
    if (!bone) throw new Error('sin hueso');
    bone.visible = false;
    expect(raycast.pick(center, camera)).toBeNull();
    bone.visible = true;
    transparency.setGhosted([IDS.bone]);
    expect(raycast.pick(center, camera)).toBeNull();
    transparency.setGhosted([]);
    transparency.setStructureOpacity(IDS.bone, 0.01);
    expect(raycast.pick(center, camera)).toBeNull();
  });

  it('la geometría de contexto visible tapa lo que hay detrás', () => {
    const { raycast, camera, model, transparency, visibility, context } = pickSetup();
    visibility.hide([IDS.skin]);
    context().position.set(0, 0, 0.5);
    model.updateMatrixWorld(true);
    expect(raycast.pick(center, camera)).toBeNull();
    transparency.setLayerOpacity(UNASSIGNED, 0.01);
    expect(raycast.pick(center, camera)?.structureId).toBe(IDS.bone);
  });

  it('descarta los impactos en la parte recortada por un plano', () => {
    const { raycast, camera, planes } = pickSetup();
    // Conserva z ≤ 0.5: la cara anterior de la piel (z = 1) queda recortada.
    planes.push(new Plane(new Vector3(0, 0, -1), 0.5));
    expect(raycast.pick(center, camera)?.structureId).toBe(IDS.bone);
  });
});

describe('DissectionController', () => {
  it('retira capas de superficial a profunda según las presentes', () => {
    const { registry, materials, visibility } = setup();
    const dissection = new DissectionController(visibility, materials);
    dissection.configure(registry.presentLayers());
    expect(dissection.dissectionSteps).toEqual(['SKIN', 'MUSCLES', 'BONES']);
    expect(dissection.setLevel(1)).toBe(1);
    expect(visibility.isStructureVisible(IDS.skin)).toBe(false);
    expect(visibility.isStructureVisible(IDS.muscle)).toBe(true);
    expect(dissection.setLevel(99)).toBe(3);
    expect(dissection.level).toBe(3);
    expect(dissection.setLevel(-2)).toBe(0);
    dissection.configure(registry.presentLayers(), ['BONES', 'SKIN']);
    expect(dissection.dissectionSteps).toEqual(['BONES', 'SKIN']);
  });

  it('crea planos por eje con la normal hacia la mitad que se conserva', () => {
    const { firstMesh, materials, visibility } = setup();
    const dissection = new DissectionController(visibility, materials);
    dissection.setPlane('SAGITTAL', { enabled: true, position: 0, flipped: false });
    expect(dissection.planes).toEqual([]); // sin caja todavía
    dissection.setBox(new Box3(new Vector3(-1, -2, -3), new Vector3(1, 2, 3)));
    const [sagittal] = dissection.planes;
    if (!sagittal) throw new Error('sin plano sagital');
    expectVector(sagittal.normal, [-1, 0, 0]); // conserva x < 0 (derecha del sujeto)
    expect(sagittal.constant).toBeCloseTo(0);
    expect((firstMesh(IDS.skin).material as MeshStandardMaterial).clippingPlanes).toHaveLength(1);
    dissection.setPlane('TRANSVERSE', { enabled: true, position: 0.5, flipped: true });
    const transverse = dissection.planes[1];
    expectVector(transverse?.normal ?? new Vector3(), [0, 1, 0]);
    expect(transverse?.distanceToPoint(new Vector3(0, 1, 0))).toBeCloseTo(0);
    dissection.setPlane('CORONAL', { enabled: true, position: 7, flipped: false });
    expect(dissection.planes[2]?.distanceToPoint(new Vector3(0, 0, 3))).toBeCloseTo(0);
    dissection.setPlane('SAGITTAL', { enabled: false, position: 0, flipped: false });
    expect(dissection.planes).toHaveLength(2);
    dissection.setBox(new Box3());
    expect(dissection.planes).toEqual([]);
    dissection.reset();
    expect(dissection.dissectionSteps).toEqual([]);
    expect(dissection.level).toBe(0);
  });
});

describe('RelationshipRenderer', () => {
  it('resalta las relacionadas presentes y traza guías desde el origen', () => {
    const { registry, materials } = setup();
    const highlight = new HighlightManager(materials);
    const relations = new RelationshipRenderer(registry, highlight);
    const count = relations.show(IDS.muscle, [
      { structureId: IDS.bone, category: 'STRUCTURAL' },
      { structureId: IDS.muscle, category: 'FUNCTIONAL' }, // la propia: se ignora
      { structureId: IDS.nerve, category: 'TOPOGRAPHIC' }, // no está en el modelo
    ]);
    expect(count).toBe(1);
    expect(relations.group.children).toHaveLength(1);
    const line = relations.group.children[0] as Line;
    expect((line.material as LineBasicMaterial).color.getHexString()).toBe(
      RELATED_STYLES.STRUCTURAL.color.slice(1),
    );
    expect(line.userData.structureId).toBe(IDS.bone);
    expect(highlight.styleFor(IDS.bone)).toBe(RELATED_STYLES.STRUCTURAL);
    const dispose = vi.spyOn(line.geometry, 'dispose');
    relations.clear();
    expect(relations.group.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalled();
    expect(highlight.styleFor(IDS.bone)).toBeNull();
    expect(relations.show('desconocida', [{ structureId: IDS.bone, category: 'FUNCTIONAL' }])).toBe(
      1,
    );
    expect(relations.group.children).toHaveLength(0); // sin origen no hay guía
  });

  it('traza una guía por instancia: de una estructura única a cada lado de una par', () => {
    const { registry, materials } = setup();
    const relations = new RelationshipRenderer(registry, new HighlightManager(materials));
    relations.show(IDS.bone, [{ structureId: IDS.muscle, category: 'FUNCTIONAL' }]);
    const ends = relations.group.children.map((child) => {
      const position = (child as Line).geometry.getAttribute('position');
      return Math.round(position.getX(1) * 10) / 10;
    });
    expect(ends.sort()).toEqual([-0.5, 0.5]);
  });
});

describe('guideSegments', () => {
  const anchor = (x: number, laterality: 'LEFT' | 'RIGHT' | 'MIDLINE') => ({
    center: new Vector3(x, 0, 0),
    laterality,
  });

  it('une izquierda con izquierda y derecha con derecha', () => {
    const segments = guideSegments(
      [anchor(0.3, 'LEFT'), anchor(-0.3, 'RIGHT')],
      [anchor(-0.25, 'RIGHT'), anchor(0.25, 'LEFT')],
    );
    expect(segments.map(([from, to]) => [from.x, to.x])).toEqual([
      [-0.3, -0.25],
      [0.3, 0.25],
    ]);
  });

  it('sin el mismo lado en el origen, usa la instancia de origen más cercana', () => {
    const segments = guideSegments(
      [anchor(0, 'MIDLINE'), anchor(2, 'RIGHT')],
      [anchor(0.4, 'LEFT'), anchor(1.8, 'MIDLINE')],
    );
    expect(segments.map(([from]) => from.x)).toEqual([0, 2]);
    expect(guideSegments([], [anchor(0, 'LEFT')])).toEqual([]);
  });
});

describe('AnnotationManager', () => {
  it('proyecta las etiquetas de la selección o de todas las estructuras', () => {
    const { registry, visibility } = setup();
    let selection: string[] = [IDS.bone];
    const annotations = new AnnotationManager(registry, visibility, () => selection);
    annotations.rebuildAnchors();
    const camera = makeCamera();
    const [label] = annotations.positions(camera, 200, 100);
    expect(label).toMatchObject({ structureId: IDS.bone, text: 'Hueso ficticio', visible: true });
    expect(label?.x).toBeCloseTo(100, 0);
    expect(label?.y).toBeLessThan(50); // el centro del hueso queda algo por encima del origen
    annotations.setLocale('en');
    expect(annotations.textFor(IDS.bone)).toBe('Fictitious bone');
    const skin = registry.entry(IDS.skin);
    if (skin) skin.name = { ...skin.name, en: '' };
    expect(annotations.textFor(IDS.skin)).toBe('Piel ficticia');
    expect(annotations.textFor('desconocida')).toBe('');
    annotations.setMode('all');
    // Una etiqueta por instancia: el músculo par tiene dos (izquierda y derecha).
    const all = annotations.positions(camera, 2000, 1000);
    expect(all).toHaveLength(4);
    expect(new Set(all.map((item) => item.key)).size).toBe(4);
    expect(
      all.filter((item) => item.structureId === IDS.muscle).map((item) => Math.round(item.x)),
    ).toEqual([1241, 759]);
    expect(all.every((item) => item.visible)).toBe(true);
    // En un lienzo pequeño se solapan: solo queda visible la primera de las que coinciden.
    const crowded = annotations.positions(camera, 200, 100);
    expect(crowded.filter((item) => item.visible).map((item) => item.structureId)).toEqual([
      IDS.skin,
    ]);
    visibility.hide([IDS.skin]);
    const hidden = annotations
      .positions(camera, 200, 100)
      .find((item) => item.structureId === IDS.skin);
    expect(hidden?.visible).toBe(false);
    annotations.setMode('none');
    expect(annotations.positions(camera, 200, 100)).toEqual([]);
    selection = ['desconocida'];
    annotations.setMode('selection');
    expect(annotations.positions(camera, 200, 100)).toEqual([]);
  });

  it('oculta las etiquetas de la parte recortada por un plano', () => {
    const { registry, visibility } = setup();
    // Conserva x ≤ 0: el músculo izquierdo (x = 0,5) queda recortado.
    const planes = [new Plane(new Vector3(-1, 0, 0), 0)];
    const annotations = new AnnotationManager(
      registry,
      visibility,
      () => [IDS.muscle],
      () => planes,
    );
    annotations.rebuildAnchors();
    const [left, right] = annotations.positions(makeCamera(), 2000, 1000);
    expect(left?.visible).toBe(false);
    expect(right?.visible).toBe(true);
  });
});
