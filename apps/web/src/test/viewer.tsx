/**
 * Dobles del visor 3D para las pruebas del frontend (jsdom no tiene WebGL). El núcleo
 * (@anatomy-lab/viewer-core) funciona de verdad; solo se sustituyen el lienzo de React Three
 * Fiber y el analizador glTF. Todos los datos son FICTICIOS.
 */
import type {
  AssetManifest,
  RelatedStructure,
  StructureCard,
  StructureRelation,
} from '@anatomy-lab/api-client';
import type { ViewerCanvasProps } from '../features/viewer/ViewerCanvas';
import { useEffect, useRef } from 'react';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  Scene,
  type WebGLRenderer,
} from 'three';
import { vi } from 'vitest';

import type { RendererLike } from '@anatomy-lab/viewer-core';

import { fictitious, makeCard, makeRelation, page } from './anatomy';
import { json, type MockedApi, mockApi, type RouteKey } from './api';

export const ASSET_ID = 'a0000000-0000-4000-8000-0000000000aa';
export const IDS = {
  skin: '00000000-0000-4000-8000-0000000000a1',
  muscle: '00000000-0000-4000-8000-0000000000a2',
  bone: '00000000-0000-4000-8000-0000000000a3',
  nerve: '00000000-0000-4000-8000-0000000000a4',
  /** Relacionada que no está en el modelo de prueba. */
  outside: '00000000-0000-4000-8000-0000000000ff',
} as const;

const GLB_URL = 'http://localhost:5173/dev-assets/ficticio/brazo/v1/modelo-high.glb';
const LOW_URL = 'http://localhost:5173/dev-assets/ficticio/brazo/v1/modelo-low.glb';

function node(name: string, id: string, overrides: Partial<AssetManifest['nodes'][number]>) {
  return {
    node: name,
    structure_id: id,
    structure_code: `FIC-${id.slice(-2)}`,
    structure_version: 1,
    name: { es: name, en: name, la: '' },
    type: 'MUSCLE' as const,
    layer: 'MUSCLES' as const,
    laterality: 'LEFT' as const,
    systems: ['muscular'],
    regions: ['arm'],
    ...overrides,
  };
}

export function viewerManifest(overrides: Partial<AssetManifest> = {}): AssetManifest {
  return {
    manifest_version: 1,
    asset: {
      id: ASSET_ID,
      title: '[FICTICIO] Modelo de prueba',
      version: '1.0.0',
      region: 'arm',
      layer: null,
      lods: ['HIGH', 'LOW'],
      files: [
        {
          lod: 'HIGH',
          format: 'GLB',
          url: GLB_URL,
          size_bytes: 16,
          checksum_sha256: null,
          compression: null,
        },
        {
          lod: 'LOW',
          format: 'GLB',
          url: LOW_URL,
          size_bytes: 16,
          checksum_sha256: null,
          compression: 'draco',
        },
      ],
    },
    provenance: {
      code: 'PRV-FIC',
      license: '[FICTICIO] Licencia de prueba',
      license_url: null,
      attribution: '[FICTICIO] Modelo de prueba sin valor anatómico.',
    },
    nodes: [
      node('skin_example_L', IDS.skin, {
        name: { es: '[FICTICIO] Piel de ejemplo', en: '[FICTITIOUS] Example skin', la: '' },
        type: 'TISSUE',
        layer: 'SKIN',
        systems: ['integumentary'],
      }),
      node('muscle_example_L', IDS.muscle, {
        name: {
          es: '[FICTICIO] Músculo de ejemplo',
          en: '[FICTITIOUS] Example muscle',
          la: 'Musculus fictus',
        },
      }),
      node('bone_example_a_L', IDS.bone, {
        name: { es: '[FICTICIO] Hueso de ejemplo A', en: '[FICTITIOUS] Example bone A', la: '' },
        type: 'BONE',
        layer: 'BONES',
        systems: ['skeletal'],
        regions: ['arm', 'forearm'],
      }),
      node('nerve_example_L', IDS.nerve, {
        name: { es: '[FICTICIO] Nervio de ejemplo', en: '[FICTITIOUS] Example nerve', la: '' },
        type: 'NERVE',
        layer: 'NERVES',
        systems: ['peripheral-nervous'],
      }),
    ],
    is_fictitious: true,
    ...overrides,
  };
}

function mesh(name: string, size: number, x = 0) {
  const object = new Mesh(new BoxGeometry(size, size, size), new MeshStandardMaterial());
  object.name = name;
  object.position.x = x;
  return object;
}

/** Modelo geométrico de prueba con los nodos del manifiesto y uno sin mapear. */
export function makeTestModel(): Group {
  const root = new Group();
  const context = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial());
  context.name = 'unmapped_ring_example_L';
  root.add(
    mesh('skin_example_L', 2),
    mesh('muscle_example_L', 0.5, 0.4),
    mesh('bone_example_a_L', 0.2),
    mesh('nerve_example_L', 0.1, -0.4),
    context,
  );
  return root;
}

export function fakeParser() {
  return {
    parse: vi.fn(() => Promise.resolve(makeTestModel())),
    setRenderer: vi.fn(),
    dispose: vi.fn(),
  };
}

function fakeRenderer(canvas: HTMLCanvasElement): RendererLike & { getContext: () => null } {
  return {
    setPixelRatio: vi.fn(),
    shadowMap: { enabled: false },
    localClippingEnabled: false,
    toneMapping: NoToneMapping,
    toneMappingExposure: 1,
    outputColorSpace: '',
    info: {
      autoReset: true,
      reset: vi.fn(),
      render: { calls: 4, triangles: 120 },
      memory: { geometries: 4, textures: 0 },
    },
    debug: { onShaderError: null },
    domElement: canvas,
    getContext: () => null,
  };
}

/** Sustituye a ViewerCanvas: conecta el visor a una escena real sin WebGL. */
export function FakeViewerCanvas({ viewer, onAttached }: ViewerCanvasProps) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = element.current;
    if (!target) return undefined;
    const renderer = fakeRenderer(document.createElement('canvas'));
    const camera = new PerspectiveCamera(45, 1, 0.01, 100);
    camera.position.set(0, 0, 5);
    viewer.attach({ renderer, scene: new Scene(), camera, domElement: target });
    onAttached(renderer as unknown as WebGLRenderer);
    return () => {
      viewer.detach();
      onAttached(null);
    };
  }, [viewer, onAttached]);
  return <div ref={element} data-testid="fake-canvas" />;
}

export const testSystems = [
  {
    code: 'integumentary',
    name: { es: 'Sistema tegumentario', en: 'Integumentary system', la: '' },
  },
  { code: 'muscular', name: { es: 'Sistema muscular', en: 'Muscular system', la: '' } },
  { code: 'skeletal', name: { es: 'Sistema esquelético', en: 'Skeletal system', la: '' } },
  {
    code: 'peripheral-nervous',
    name: { es: 'Sistema nervioso periférico', en: 'Peripheral nervous system', la: '' },
  },
].map((item, index) => ({
  ...item,
  description: { es: '', en: '' },
  display_order: index,
  structure_count: 1,
}));

export const testRegions = [
  { code: 'arm', name: { es: 'Brazo', en: 'Arm', la: '' }, parent: 'upper-limb' },
  { code: 'forearm', name: { es: 'Antebrazo', en: 'Forearm', la: '' }, parent: 'upper-limb' },
].map((item, index) => ({
  ...item,
  description: { es: '', en: '' },
  display_order: index,
  structure_count: 1,
  total_structure_count: 1,
}));

const reference = (id: string, es: string, type: RelatedStructure['type']) => ({
  id,
  code: `FIC-${id.slice(-2)}`,
  type,
  name: { es, en: es, la: '' },
});

/** Fichas y relaciones FICTICIAS de las estructuras del modelo de prueba. */
export const viewerCards: Record<string, StructureCard> = {
  [IDS.muscle]: makeCard(IDS.muscle, {
    type: 'MUSCLE',
    description: { es: '[FICTICIO] Descripción de prueba.', en: '[FICTITIOUS] Test description.' },
    details: { kind: 'muscle', action: fictitious('Acción de prueba.') },
  }),
  [IDS.nerve]: makeCard(IDS.nerve, {
    type: 'NERVE',
    details: {
      kind: 'nerve',
      roots: '',
      fiber_type: 'MIXED',
      trajectory: fictitious('Trayecto de prueba.'),
    },
  }),
  [IDS.bone]: makeCard(IDS.bone, { type: 'BONE' }),
  [IDS.skin]: makeCard(IDS.skin, { type: 'TISSUE' }),
};

export const viewerRelations: Record<string, StructureRelation[]> = {
  [IDS.muscle]: [
    makeRelation('ORIGINATES_FROM', IDS.bone, {
      category: 'STRUCTURAL',
      related_structure: reference(IDS.bone, '[FICTICIO] Hueso de ejemplo A', 'BONE'),
    }),
    makeRelation('INNERVATED_BY', IDS.nerve, {
      direction: 'incoming',
      modality: 'MOTOR',
      related_structure: reference(IDS.nerve, '[FICTICIO] Nervio de ejemplo', 'NERVE'),
    }),
    makeRelation('ADJACENT_TO', IDS.outside, {
      category: 'TOPOGRAPHIC',
      label: { es: 'adyacente a', en: 'adjacent to' },
      related_structure: reference(IDS.outside, '[FICTICIO] Arteria de ejemplo', 'ARTERY'),
    }),
  ],
  [IDS.nerve]: [
    makeRelation('INNERVATES', IDS.muscle, {
      modality: 'MOTOR',
      related_structure: reference(IDS.muscle, '[FICTICIO] Músculo de ejemplo', 'MUSCLE'),
    }),
  ],
};

/** API simulada del visor y fetch de los archivos GLB (sin construir Request: jsdom y AbortSignal). */
export function mockViewerApi(manifest: AssetManifest = viewerManifest()): MockedApi {
  const api = mockApi({
    [`GET /api/v1/anatomy/assets/${ASSET_ID}/manifest/` as RouteKey]: () => json(manifest),
    'GET /api/v1/anatomy/systems/': () => json(testSystems),
    'GET /api/v1/anatomy/regions/': () => json(testRegions),
    ...Object.fromEntries(
      Object.entries(viewerCards).flatMap(([id, card]) => [
        [`GET /api/v1/anatomy/structures/${id}/`, () => json(card)],
        [
          `GET /api/v1/anatomy/structures/${id}/relations/`,
          () => json(page(viewerRelations[id] ?? [])),
        ],
      ]),
    ),
  });
  const apiFetch = api.fetch;
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/dev-assets/')) {
      return Promise.resolve(
        new Response(new Uint8Array(16), { headers: { 'content-length': '16' } }),
      );
    }
    return apiFetch(input, init);
  });
  return api;
}
