import {
  BoxGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Box3,
} from 'three';
import { vi } from 'vitest';

import type { ControlsAdapter, LookAt } from '../src/managers/CameraManager';
import type { GltfParser } from '../src/managers/ModelLoader';
import type { RendererLike } from '../src/managers/RendererManager';
import type { ManifestFile, ManifestNode, ViewerManifest } from '../src/types';

/** Identificadores de las estructuras FICTICIAS de prueba. */
export const IDS = {
  skin: '00000000-0000-4000-8000-000000000001',
  muscle: '00000000-0000-4000-8000-000000000002',
  bone: '00000000-0000-4000-8000-000000000003',
  nerve: '00000000-0000-4000-8000-000000000004',
} as const;

function mesh(name: string, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) {
  const object = new Mesh(geometry, material);
  object.name = name;
  object.position.set(x, y, z);
  return object;
}

/**
 * Modelo geométrico FICTICIO: piel envolvente, músculo izquierdo y derecho, un hueso con dos
 * mallas hijas y una malla de contexto sin mapear. Todas comparten material (para comprobar
 * que se clonan por malla).
 */
export function makeModel(): Group {
  const material = new MeshStandardMaterial({ color: '#cc8866' });
  const root = new Group();
  root.name = 'brazo_ficticio';
  const bone = new Group();
  bone.name = 'bone_example';
  bone.add(
    mesh('bone_example_shaft', new BoxGeometry(0.2, 1.2, 0.2), material),
    mesh('bone_example_head', new SphereGeometry(0.15, 8, 8), material, 0, 0.7, 0),
  );
  root.add(
    mesh('skin_example', new BoxGeometry(2, 2, 2), material),
    mesh('muscle_example_L', new BoxGeometry(0.4, 1, 0.4), material, 0.5, 0, 0),
    mesh('muscle_example_R', new BoxGeometry(0.4, 1, 0.4), material, -0.5, 0, 0),
    bone,
    mesh('context_mesh', new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial(), 0, -0.9, 0),
  );
  return root;
}

export function manifestNode(
  name: string,
  structureId: string,
  overrides: Partial<ManifestNode> = {},
): ManifestNode {
  return {
    node: name,
    structure_id: structureId,
    structure_code: `FIC-${structureId.slice(-1)}`,
    structure_version: 1,
    name: { es: name, en: name, la: name },
    type: 'MUSCLE',
    layer: 'MUSCLES',
    laterality: 'NOT_APPLICABLE',
    systems: ['muscular'],
    regions: ['brazo'],
    ...overrides,
  };
}

export const HIGH_URL = 'https://cdn.test/ficticio/brazo/v1/brazo_high.glb';
export const LOW_URL = 'https://cdn.test/ficticio/brazo/v1/brazo_low.glb';

export function file(
  lod: ManifestFile['lod'],
  overrides: Partial<ManifestFile> = {},
): ManifestFile {
  return {
    lod,
    format: 'GLB',
    url: `https://cdn.test/ficticio/brazo/v1/brazo_${lod.toLowerCase()}.glb`,
    size_bytes: 64,
    checksum_sha256: null,
    compression: lod === 'LOW' ? 'draco' : null,
    ...overrides,
  };
}

export function makeManifest(overrides: Partial<ViewerManifest> = {}): ViewerManifest {
  return {
    manifest_version: 1,
    asset: {
      id: 'a0000000-0000-4000-8000-000000000001',
      title: 'Brazo ficticio',
      version: '1.0.0',
      region: 'brazo',
      layer: null,
      lods: ['HIGH', 'LOW'],
      files: [file('HIGH'), file('LOW')],
    },
    provenance: {
      code: 'FIC-PROV',
      license: 'CC0-1.0',
      license_url: null,
      attribution: 'Modelo geométrico de prueba',
    },
    nodes: [
      manifestNode('skin_example', IDS.skin, {
        name: { es: 'Piel ficticia', en: 'Fictitious skin', la: 'Cutis ficta' },
        type: 'TISSUE',
        layer: 'SKIN',
        systems: ['tegumentario'],
      }),
      manifestNode('muscle_example_L', IDS.muscle, {
        name: { es: 'Músculo ficticio', en: 'Fictitious muscle', la: 'Musculus fictus' },
        laterality: 'LEFT',
      }),
      manifestNode('muscle_example_R', IDS.muscle, {
        name: { es: 'Músculo ficticio', en: 'Fictitious muscle', la: 'Musculus fictus' },
        laterality: 'RIGHT',
      }),
      manifestNode('bone_example', IDS.bone, {
        name: { es: 'Hueso ficticio', en: 'Fictitious bone', la: 'Os fictum' },
        type: 'BONE',
        layer: 'BONES',
        systems: ['esqueletico'],
      }),
      manifestNode('missing_node', IDS.nerve, {
        name: { es: 'Nervio ficticio', en: 'Fictitious nerve', la: 'Nervus fictus' },
        type: 'NERVE',
        layer: 'NERVES',
        systems: ['nervioso'],
      }),
    ],
    is_fictitious: true,
    ...overrides,
  };
}

/** Controles de cámara sin DOM: mueven la cámara de verdad para que el raycasting funcione. */
export class FakeControls implements ControlsAdapter {
  enabled = true;
  limits: [number, number] | null = null;
  readonly listeners = new Set<() => void>();
  moving = false;
  setLookAt = vi.fn((position: Vector3, target: Vector3) => {
    this.position.copy(position);
    this.target.copy(target);
    this.camera.position.copy(position);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  });
  fitToBox = vi.fn((box: Box3) => {
    void box;
  });
  rotate = vi.fn();
  dolly = vi.fn();
  dispose = vi.fn();
  readonly position = new Vector3();
  readonly target = new Vector3();

  constructor(readonly camera: PerspectiveCamera) {}

  getLookAt(): LookAt {
    return { position: this.position.clone(), target: this.target.clone() };
  }

  setDistanceLimits(min: number, max: number): void {
    this.limits = [min, max];
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emitChange(): void {
    for (const listener of this.listeners) listener();
  }

  update(): boolean {
    return this.moving;
  }
}

export interface FakeRenderer extends RendererLike {
  pixelRatio: number;
  resetInfo: ReturnType<typeof vi.fn>;
  dispatch(type: string): Event;
  listenerCount(): number;
}

export function makeRenderer(): FakeRenderer {
  const target = new EventTarget();
  let listeners = 0;
  const resetInfo = vi.fn();
  const renderer: FakeRenderer = {
    resetInfo,
    pixelRatio: 1,
    setPixelRatio(value: number) {
      renderer.pixelRatio = value;
    },
    shadowMap: { enabled: false },
    localClippingEnabled: false,
    toneMapping: 0,
    toneMappingExposure: 0,
    outputColorSpace: '',
    info: {
      autoReset: true,
      reset: resetInfo,
      render: { calls: 12, triangles: 3400 },
      memory: { geometries: 6, textures: 0 },
    },
    debug: { onShaderError: null },
    domElement: {
      addEventListener: (...args: Parameters<EventTarget['addEventListener']>) => {
        listeners += 1;
        target.addEventListener(...args);
      },
      removeEventListener: (...args: Parameters<EventTarget['removeEventListener']>) => {
        listeners -= 1;
        target.removeEventListener(...args);
      },
    } as RendererLike['domElement'],
    dispatch(type: string) {
      const event = new Event(type, { cancelable: true });
      target.dispatchEvent(event);
      return event;
    },
    listenerCount: () => listeners,
  };
  return renderer;
}

/** Elemento de 100 × 100 px que recibe eventos de puntero simulados. */
export class FakeElement extends EventTarget {
  width = 100;
  height = 100;

  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width, height: this.height } as DOMRect;
  }

  pointer(type: string, init: Partial<PointerEvent> = {}): void {
    this.dispatchEvent(
      Object.assign(new Event(type), {
        pointerId: 1,
        button: 0,
        clientX: 50,
        clientY: 50,
        pointerType: 'mouse',
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        ...init,
      }),
    );
  }

  click(init: Partial<PointerEvent> = {}): void {
    this.pointer('pointerdown', init);
    this.pointer('pointerup', init);
  }
}

export function makeCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(45, 1, 0.01, 100);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

export function makeScene(): Scene {
  return new Scene();
}

/** Analizador glTF de prueba: devuelve un modelo nuevo en cada llamada. */
export function makeParser(factory: () => Group = makeModel) {
  return {
    parse: vi.fn<GltfParser['parse']>(() => Promise.resolve(factory())),
    dispose: vi.fn<() => void>(),
  };
}

export interface FetchRoute {
  status?: number;
  bytes?: Uint8Array<ArrayBuffer>;
  /** La respuesta no llega hasta que se llama a ``release``. */
  hold?: boolean;
}

/** fetch de prueba con rutas por URL; respeta AbortSignal. */
export function makeFetch(routes: Record<string, FetchRoute>) {
  const pending: (() => void)[] = [];
  const calls: string[] = [];
  const fetchImpl = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    const route = routes[url];
    const signal = init?.signal ?? undefined;
    const respond = () => {
      if (!route) return new Response('not found', { status: 404 });
      const bytes = route.bytes ?? new Uint8Array(64).fill(7);
      return new Response(bytes, {
        status: route.status ?? 200,
        headers: { 'content-length': String(bytes.byteLength) },
      });
    };
    return new Promise<Response>((resolve, reject) => {
      const abort = () => reject(new DOMException('Aborted', 'AbortError'));
      if (signal?.aborted) {
        abort();
        return;
      }
      signal?.addEventListener('abort', abort, { once: true });
      if (route?.hold) pending.push(() => resolve(respond()));
      else resolve(respond());
    });
  });
  return {
    fetch: fetchImpl as unknown as typeof fetch,
    calls,
    release: () => {
      for (const resolve of pending.splice(0)) resolve();
    },
  };
}

/** Espera a que se resuelvan las promesas pendientes. */
export async function flush(times = 5): Promise<void> {
  for (let index = 0; index < times; index += 1)
    await new Promise((resolve) => setTimeout(resolve, 0));
}
