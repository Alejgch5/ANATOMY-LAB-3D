/**
 * Modelo geométrico FICTICIO de desarrollo y pruebas del visor 3D.
 *
 * Son primitivas (cápsulas, cilindros, tubos, una esfera y un toro) colocadas como dos
 * «miembros» simétricos. NO representa anatomía real: sirve para probar capas, disección,
 * selección, lateralidad, planos de corte, niveles de detalle y compresión.
 *
 * Convención de ejes (docs/3D_ENGINE.md): Y+ superior, Z+ anterior, X+ izquierda del
 * sujeto. Unidades: metros (glTF).
 */
import { type Buffer, Document, Logger, type Material, type Primitive } from '@gltf-transform/core';
import {
  type BufferAttribute,
  type BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  LatheGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';

export type Detail = 'HIGH' | 'LOW';
export type Side = 'L' | 'R';
type Vec3 = [number, number, number];

export const FICTITIOUS_NOTICE =
  'FICTICIO: modelo geométrico de prueba de ANATOMY LAB 3D. No representa anatomía real.';

/** Separación de cada miembro respecto al plano medio sagital (x = 0). */
export const LIMB_OFFSET = 0.3;

interface Resolution {
  radial: number;
  cap: number;
  sphere: [number, number];
  lathe: number;
  tubular: number;
  tube: number;
  torus: [number, number];
}

/** Segmentos de las primitivas por nivel de detalle. */
export const RESOLUTION: Readonly<Record<Detail, Resolution>> = {
  HIGH: { radial: 32, cap: 8, sphere: [24, 16], lathe: 24, tubular: 48, tube: 10, torus: [12, 48] },
  LOW: { radial: 12, cap: 3, sphere: [12, 8], lathe: 8, tubular: 16, tube: 6, torus: [6, 16] },
};

/** Colores convencionales de atlas (sRGB) para distinguir capas a simple vista. */
const MATERIALS = {
  piel: { color: '#d9a88a', roughness: 0.7 },
  fascia: { color: '#e6e1d3', roughness: 0.6 },
  musculo: { color: '#b3473f', roughness: 0.55 },
  hueso: { color: '#e8dcc0', roughness: 0.8 },
  articulacion: { color: '#9ec7d6', roughness: 0.4 },
  nervio: { color: '#e5c84f', roughness: 0.5 },
  arteria: { color: '#d0312d', roughness: 0.4 },
  vena: { color: '#3f5fbf', roughness: 0.4 },
  contexto: { color: '#8a8f98', roughness: 0.6 },
} as const;
type MaterialKey = keyof typeof MATERIALS;

export interface FictitiousPart {
  /** Prefijo del nodo; el nombre final añade _L o _R. */
  base: string;
  /** Clave de la estructura FICTICIA de seed_fictitious_content (null = sin mapear). */
  structure: string | null;
  material: MaterialKey;
  /** ``medial``: sentido hacia el plano medio en el eje X (-1 en el izquierdo, +1 en el derecho). */
  build(resolution: Resolution, medial: number): { geometry: BufferGeometry; position: Vec3 };
}

function vessel(points: Vec3[], radius: number, resolution: Resolution): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  return new TubeGeometry(curve, resolution.tubular, radius, resolution.tube, false);
}

/** Huso (perfil sinusoidal en torno al eje Y) de radio máximo ``0,004 + bulge``. */
function spindle(resolution: Resolution, bulge = 0.031): BufferGeometry {
  const points: Vector2[] = [];
  for (let step = 0; step <= resolution.lathe; step += 1) {
    const t = step / resolution.lathe;
    points.push(new Vector2(0.004 + bulge * Math.sin(Math.PI * t), -0.18 + 0.36 * t));
  }
  return new LatheGeometry(points, resolution.radial);
}

export const PARTS: readonly FictitiousPart[] = [
  {
    base: 'skin_example',
    structure: 'skin',
    material: 'piel',
    build: (r) => ({
      geometry: new CapsuleGeometry(0.1, 0.9, r.cap, r.radial),
      position: [0, 0, 0],
    }),
  },
  {
    base: 'fascia_example',
    structure: 'fascia',
    material: 'fascia',
    build: (r) => ({
      geometry: new CylinderGeometry(0.085, 0.085, 0.98, r.radial, 1, false),
      position: [0, 0, 0],
    }),
  },
  {
    base: 'muscle_example',
    structure: 'muscle',
    material: 'musculo',
    build: (r) => ({ geometry: spindle(r), position: [0, 0.25, 0.04] }),
  },
  {
    // Segundo músculo, posterior y algo más fino: el nervio ficticio inerva a los dos.
    base: 'muscle_example_b',
    structure: 'muscle_b',
    material: 'musculo',
    build: (r) => ({ geometry: spindle(r, 0.026), position: [0, 0.22, -0.042] }),
  },
  {
    base: 'bone_example_a',
    structure: 'bone_a',
    material: 'hueso',
    build: (r) => ({
      geometry: new CapsuleGeometry(0.028, 0.4, r.cap, r.radial),
      position: [0, 0.25, 0],
    }),
  },
  {
    base: 'bone_example_b',
    structure: 'bone_b',
    material: 'hueso',
    build: (r) => ({
      geometry: new CapsuleGeometry(0.024, 0.4, r.cap, r.radial),
      position: [0, -0.25, 0],
    }),
  },
  {
    base: 'joint_example',
    structure: 'joint',
    material: 'articulacion',
    build: (r) => ({
      geometry: new SphereGeometry(0.045, r.sphere[0], r.sphere[1]),
      position: [0, 0, 0],
    }),
  },
  {
    base: 'nerve_example',
    structure: 'nerve',
    material: 'nervio',
    build: (r, m) => ({
      geometry: vessel(
        [
          [m * 0.045, 0.47, -0.04],
          [m * 0.05, 0.2, -0.045],
          [m * 0.04, -0.05, -0.035],
          [m * 0.035, -0.47, -0.03],
        ],
        0.006,
        r,
      ),
      position: [0, 0, 0],
    }),
  },
  {
    base: 'artery_example',
    structure: 'artery',
    material: 'arteria',
    build: (r, m) => ({
      geometry: vessel(
        [
          [m * 0.05, 0.47, 0.02],
          [m * 0.055, 0.2, 0.025],
          [m * 0.045, -0.05, 0.03],
          [m * 0.035, -0.47, 0.035],
        ],
        0.008,
        r,
      ),
      position: [0, 0, 0],
    }),
  },
  {
    base: 'vein_example',
    structure: 'vein',
    material: 'vena',
    build: (r, m) => ({
      geometry: vessel(
        [
          [-m * 0.06, 0.47, 0.035],
          [-m * 0.065, 0.2, 0.03],
          [-m * 0.055, -0.05, 0.03],
          [-m * 0.05, -0.47, 0.025],
        ],
        0.009,
        r,
      ),
      position: [0, 0, 0],
    }),
  },
  {
    // Sin estructura en el manifiesto: el visor la muestra como contexto no seleccionable.
    base: 'unmapped_ring_example',
    structure: null,
    material: 'contexto',
    build: (r) => ({
      geometry: new TorusGeometry(0.05, 0.008, r.torus[0], r.torus[1]).rotateX(Math.PI / 2),
      position: [0, 0, 0],
    }),
  },
];

export const SIDES: readonly Side[] = ['L', 'R'];
export const LATERALITY: Readonly<Record<Side, 'LEFT' | 'RIGHT'>> = { L: 'LEFT', R: 'RIGHT' };
export const LIMB_NODES: Readonly<Record<Side, string>> = {
  L: 'miembro_izquierdo_ficticio',
  R: 'miembro_derecho_ficticio',
};

export function nodeName(part: FictitiousPart, side: Side): string {
  return `${part.base}_${side}`;
}

/** Nodos mapeados a estructuras ficticias, con su lateralidad (para el comando de datos). */
export function mappedNodes(): { node: string; structure: string; laterality: 'LEFT' | 'RIGHT' }[] {
  return SIDES.flatMap((side) =>
    PARTS.filter((part) => part.structure !== null).map((part) => ({
      node: nodeName(part, side),
      structure: part.structure ?? '',
      laterality: LATERALITY[side],
    })),
  );
}

export function unmappedNodes(): string[] {
  return SIDES.flatMap((side) =>
    PARTS.filter((part) => part.structure === null).map((part) => nodeName(part, side)),
  );
}

function accessorArray(attribute: BufferAttribute): Float32Array<ArrayBuffer> {
  return Float32Array.from(attribute.array as ArrayLike<number>);
}

function toPrimitive(
  document: Document,
  buffer: Buffer,
  geometry: BufferGeometry,
  material: Material,
): Primitive {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const normal = geometry.getAttribute('normal') as BufferAttribute;
  const primitive = document
    .createPrimitive()
    .setAttribute(
      'POSITION',
      document.createAccessor().setType('VEC3').setArray(accessorArray(position)).setBuffer(buffer),
    )
    .setAttribute(
      'NORMAL',
      document.createAccessor().setType('VEC3').setArray(accessorArray(normal)).setBuffer(buffer),
    )
    .setMaterial(material);
  const index = geometry.getIndex();
  if (index) {
    const source = index.array as ArrayLike<number>;
    const indices = position.count > 65535 ? Uint32Array.from(source) : Uint16Array.from(source);
    primitive.setIndices(
      document.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer),
    );
  }
  return primitive;
}

/** Documento glTF del modelo ficticio para un nivel de detalle (sin comprimir). */
export function buildFictitiousDocument(detail: Detail): Document {
  const document = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  const buffer = document.createBuffer();
  const root = document.getRoot();
  root.getAsset().copyright = FICTITIOUS_NOTICE;
  root.setExtras({ ficticio: true, aviso: FICTITIOUS_NOTICE, nivelDeDetalle: detail });

  const materials = new Map<MaterialKey, Material>();
  for (const [key, spec] of Object.entries(MATERIALS) as [
    MaterialKey,
    (typeof MATERIALS)[MaterialKey],
  ][]) {
    const color = new Color(spec.color); // componentes lineales, como exige glTF
    materials.set(
      key,
      document
        .createMaterial(key)
        .setBaseColorFactor([color.r, color.g, color.b, 1])
        .setMetallicFactor(0)
        .setRoughnessFactor(spec.roughness),
    );
  }

  const scene = document.createScene('modelo_ficticio');
  const model = document.createNode('brazo_ficticio').setExtras({ ficticio: true });
  scene.addChild(model);
  root.setDefaultScene(scene);
  for (const side of SIDES) {
    const sign = side === 'L' ? 1 : -1; // X+ = izquierda del sujeto
    const limb = document.createNode(LIMB_NODES[side]).setTranslation([sign * LIMB_OFFSET, 0, 0]);
    model.addChild(limb);
    for (const part of PARTS) {
      const { geometry, position } = part.build(RESOLUTION[detail], -sign);
      const name = nodeName(part, side);
      const material = materials.get(part.material);
      if (!material) throw new Error(`Material desconocido: ${part.material}`);
      const mesh = document
        .createMesh(name)
        .addPrimitive(toPrimitive(document, buffer, geometry, material));
      limb.addChild(document.createNode(name).setMesh(mesh).setTranslation(position));
      geometry.dispose();
    }
  }
  return document;
}
