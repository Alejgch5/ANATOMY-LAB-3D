/**
 * Genera el cuerpo humano REAL completo de BodyParts3D 4.0 (CC BY 4.0, ADR 0037): las 2233
 * mallas de la Release 4.0 (todas menos un duplicado exacto), en tres niveles de detalle.
 *
 *   pnpm --filter @anatomy-lab/asset-tools generate:body --source <carpeta>
 *
 * La carpeta es la misma que la del esqueleto (los tres archivos oficiales, con sus sumas
 * SHA-256 verificadas). Qué malla es cada nodo, su estructura genérica, su lado y su grupo los
 * decide el backend (python manage.py curate_bodyparts3d_body, con FMA 5.1.0) y los escribe en
 * body_nodes.json: aquí solo se convierte la geometría. Escribe los GLB y ATRIBUCION.txt en
 * apps/web/dev-assets/ y body_model.json, que usa el comando import_bodyparts3d_body.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { type Buffer, Document, Logger, type Material } from '@gltf-transform/core';
import { dedup, draco, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';

import { type ObjMesh, parseObj } from './bodyparts3d/obj.ts';
import { BODY_MODIFICATIONS, BODYPARTS3D } from './bodyparts3d/source.ts';
import { readSource, type SkeletonDetail } from './generate-skeleton.ts';
import { inspectGlb, sha256 } from './inspect.ts';
import { createIO } from './io.ts';
import { BODY_DATA_FILE, BODY_NODES_FILE, BODY_STORAGE_PREFIX, DEV_ASSETS_DIR } from './paths.ts';

export interface BodyNode {
  node: string;
  fma: string;
  name: string;
  generic_fma: string;
  generic_name: string;
  laterality: 'LEFT' | 'RIGHT' | 'MIDLINE';
  group: string;
}

export interface BodyNodesFile {
  excluded: Record<string, string>;
  nodes: BodyNode[];
}

/** Simplificación de cada nivel (como el esqueleto): proporción de vértices y error relativo. */
const SIMPLIFICATION: Record<SkeletonDetail, { ratio: number; error: number } | null> = {
  HIGH: null,
  MEDIUM: { ratio: 0.35, error: 0.002 },
  LOW: { ratio: 0.1, error: 0.01 },
};

/** Material de cada grupo (colores sRGB; glTF guarda componentes lineales). */
export const GROUP_MATERIALS: Record<string, { name: string; color: [number, number, number] }> = {
  BONE: { name: 'hueso', color: [0.89, 0.85, 0.75] },
  COSTAL_CARTILAGE: { name: 'cartilago_costal', color: [0.74, 0.84, 0.88] },
  INTERVERTEBRAL_DISC: { name: 'disco_intervertebral', color: [0.62, 0.77, 0.81] },
  SKIN: { name: 'piel', color: [0.87, 0.7, 0.6] },
  MUSCLE: { name: 'musculo', color: [0.72, 0.25, 0.22] },
  TENDON: { name: 'tendon', color: [0.92, 0.9, 0.82] },
  FASCIA: { name: 'fascia', color: [0.85, 0.82, 0.72] },
  LIGAMENT: { name: 'ligamento', color: [0.85, 0.85, 0.78] },
  ARTERY: { name: 'arteria', color: [0.8, 0.12, 0.12] },
  VEIN: { name: 'vena', color: [0.18, 0.3, 0.7] },
  HEART: { name: 'corazon', color: [0.62, 0.15, 0.18] },
  NERVE: { name: 'nervio', color: [0.95, 0.85, 0.35] },
  CNS: { name: 'sistema_nervioso_central', color: [0.85, 0.75, 0.7] },
  RESPIRATORY: { name: 'respiratorio', color: [0.85, 0.55, 0.6] },
  DIGESTIVE: { name: 'digestivo', color: [0.8, 0.55, 0.4] },
  URINARY: { name: 'urinario', color: [0.7, 0.55, 0.3] },
  GENITAL: { name: 'genital', color: [0.8, 0.6, 0.55] },
  ENDOCRINE: { name: 'endocrino', color: [0.75, 0.55, 0.65] },
  LYMPHATIC: { name: 'linfatico', color: [0.55, 0.65, 0.4] },
  SENSE: { name: 'organos_de_los_sentidos', color: [0.9, 0.88, 0.85] },
  // Cuerpo femenino del Human Reference Atlas (ADR 0039).
  GENITAL_FEMALE: { name: 'genital_femenino', color: [0.82, 0.5, 0.56] },
  BREAST: { name: 'mama', color: [0.93, 0.76, 0.68] },
};

const srgbToLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

export async function readBodyNodes(path = BODY_NODES_FILE): Promise<BodyNodesFile> {
  return JSON.parse(await readFile(path, 'utf8')) as BodyNodesFile;
}

/** Mallas de los nodos, ya leídas (el texto de cada OBJ se descarta al leerlo). */
export function extractBodyMeshes(
  zip: Uint8Array,
  nodes: readonly BodyNode[],
): Map<string, ObjMesh> {
  const wanted = new Set(nodes.map((node) => node.node));
  const prefix = 'isa_BP3D_4.0_obj_99/';
  const files = unzipSync(zip, {
    filter: (file) =>
      file.name.startsWith(prefix) && wanted.has(file.name.slice(prefix.length, -4)),
  });
  const decoder = new TextDecoder();
  const meshes = new Map<string, ObjMesh>();
  for (const [name, bytes] of Object.entries(files)) {
    meshes.set(name.slice(prefix.length, -4), parseObj(decoder.decode(bytes)));
    delete files[name];
  }
  const missing = [...wanted].filter((node) => !meshes.has(node));
  if (missing.length > 0) throw new Error(`Faltan mallas en el ZIP: ${missing.join(', ')}.`);
  return meshes;
}

/** Huella de la geometría (posiciones e índices) para detectar duplicados exactos. */
export function geometryFingerprint(mesh: ObjMesh): string {
  return createHash('sha256')
    .update(new Uint8Array(mesh.positions.buffer))
    .update(new Uint8Array(mesh.indices.buffer))
    .digest('hex');
}

/** Duplicados exactos entre los nodos (deben estar excluidos de forma explícita). */
export function findDuplicates(meshes: ReadonlyMap<string, ObjMesh>): [string, string][] {
  const seen = new Map<string, string>();
  const duplicates: [string, string][] = [];
  for (const node of [...meshes.keys()].sort()) {
    const mesh = meshes.get(node);
    if (!mesh) continue;
    const fingerprint = geometryFingerprint(mesh);
    const first = seen.get(fingerprint);
    if (first) duplicates.push([first, node]);
    else seen.set(fingerprint, node);
  }
  return duplicates;
}

export function buildBody(meshes: ReadonlyMap<string, ObjMesh>, nodes: readonly BodyNode[]) {
  const document = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  const buffer: Buffer = document.createBuffer();
  const root = document.getRoot();
  root.getAsset().copyright = BODYPARTS3D.attribution;
  root.getAsset().generator = 'ANATOMY LAB 3D asset-pipeline (generate:body)';
  root.setExtras({
    fuente: `${BODYPARTS3D.name} ${BODYPARTS3D.release}`,
    licencia: BODYPARTS3D.license,
    atribucion: BODYPARTS3D.attribution,
    modificaciones: [...BODY_MODIFICATIONS],
  });
  const materials = new Map<string, Material>();
  const material = (group: string): Material => {
    const existing = materials.get(group);
    if (existing) return existing;
    const spec = GROUP_MATERIALS[group];
    if (!spec) throw new Error(`Grupo sin material: ${group}.`);
    const [r, g, b] = spec.color.map(srgbToLinear) as [number, number, number];
    const created = document
      .createMaterial(spec.name)
      .setBaseColorFactor([r, g, b, 1])
      .setMetallicFactor(0)
      .setRoughnessFactor(0.65);
    materials.set(group, created);
    return created;
  };
  const scene = document.createScene('cuerpo_bodyparts3d');
  const body = document.createNode('cuerpo');
  scene.addChild(body);
  root.setDefaultScene(scene);
  for (const element of [...nodes].sort((a, b) => a.node.localeCompare(b.node, 'en'))) {
    const mesh = meshes.get(element.node);
    if (!mesh) throw new Error(`Falta la malla de ${element.node}.`);
    const accessor = (
      type: 'VEC3' | 'SCALAR',
      array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    ) => document.createAccessor().setType(type).setArray(array.slice()).setBuffer(buffer);
    const primitive = document
      .createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', mesh.positions))
      .setAttribute('NORMAL', accessor('VEC3', mesh.normals))
      .setIndices(accessor('SCALAR', mesh.indices))
      .setMaterial(material(element.group));
    const node = document
      .createNode(element.node)
      .setMesh(document.createMesh(element.node).addPrimitive(primitive))
      .setExtras({ fma: element.fma, nombre: element.name, fmaGenerico: element.generic_fma });
    body.addChild(node);
  }
  return document;
}

export async function generateBodyGlb(
  meshes: ReadonlyMap<string, ObjMesh>,
  nodes: readonly BodyNode[],
  detail: SkeletonDetail,
): Promise<Uint8Array> {
  const io = await createIO();
  const document = buildBody(meshes, nodes);
  document.getRoot().setExtras({ ...document.getRoot().getExtras(), nivelDeDetalle: detail });
  const level = SIMPLIFICATION[detail];
  await MeshoptSimplifier.ready;
  await document.transform(
    weld(),
    ...(level
      ? [simplify({ simplifier: MeshoptSimplifier, ratio: level.ratio, error: level.error })]
      : []),
    dedup(),
    prune(),
    draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10 }),
  );
  return io.writeBinary(document);
}

function attributionText(): string {
  return [
    'ANATOMY LAB 3D: cuerpo humano completo a partir de BodyParts3D',
    '',
    BODYPARTS3D.attribution,
    `Licencia: ${BODYPARTS3D.licenseName} (${BODYPARTS3D.licenseUrl}).`,
    `Fuente: ${BODYPARTS3D.name} Release ${BODYPARTS3D.release} (${BODYPARTS3D.releasedOn}), ${BODYPARTS3D.holder}.`,
    `Archivo: ${BODYPARTS3D.files['isa_BP3D_4.0_obj_99.zip'].url}`,
    `SHA-256: ${BODYPARTS3D.files['isa_BP3D_4.0_obj_99.zip'].sha256} (obtenido el ${BODYPARTS3D.retrievedOn}).`,
    `Publicación: ${BODYPARTS3D.literature}.`,
    '',
    'Modificaciones realizadas por ANATOMY LAB 3D:',
    ...BODY_MODIFICATIONS.map((line) => `- ${line}`),
    '',
    'La clasificación de las mallas por sistemas usa FMA 5.1.0 (Structural Informatics Group,',
    'University of Washington; CC BY 4.0).',
    '',
  ].join('\n');
}

export async function generateBody(directory: string) {
  const source = await readSource(directory);
  const { nodes, excluded } = await readBodyNodes();
  const meshes = extractBodyMeshes(source.zip, nodes);
  const duplicates = findDuplicates(meshes).filter(([, second]) => !(second in excluded));
  if (duplicates.length > 0) {
    throw new Error(
      `Duplicados exactos sin excluir: ${duplicates.map((pair) => pair.join(' = ')).join(', ')}.`,
    );
  }
  const files = [];
  for (const detail of ['HIGH', 'MEDIUM', 'LOW'] as const) {
    const bytes = await generateBodyGlb(meshes, nodes, detail);
    const storageKey = `${BODY_STORAGE_PREFIX}/cuerpo-${detail.toLowerCase()}.glb`;
    const path = `${DEV_ASSETS_DIR}/${storageKey}`;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
    const report = await inspectGlb(bytes);
    files.push({
      lod: detail,
      storage_key: storageKey,
      size_bytes: bytes.byteLength,
      checksum_sha256: sha256(bytes),
      compression: 'draco',
      triangles: report.triangles,
    });
  }
  await writeFile(`${DEV_ASSETS_DIR}/${BODY_STORAGE_PREFIX}/ATRIBUCION.txt`, attributionText());
  const data = {
    _aviso:
      'Generado por tools/asset-pipeline (pnpm --filter @anatomy-lab/asset-tools generate:body). No editar a mano.',
    source: {
      name: BODYPARTS3D.name,
      release: BODYPARTS3D.release,
      released_on: BODYPARTS3D.releasedOn,
      holder: BODYPARTS3D.holder,
      homepage: BODYPARTS3D.homepage,
      license: BODYPARTS3D.license,
      license_url: BODYPARTS3D.licenseUrl,
      attribution: BODYPARTS3D.attribution,
      literature: BODYPARTS3D.literature,
      pmid: BODYPARTS3D.pmid,
      retrieved_on: BODYPARTS3D.retrievedOn,
      files: BODYPARTS3D.files,
      modifications: [...BODY_MODIFICATIONS],
    },
    excluded,
    files,
    nodes,
  };
  await writeFile(BODY_DATA_FILE, `${JSON.stringify(data, null, 2)}\n`);
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({ options: { source: { type: 'string' } } });
  const directory = values.source ?? process.env.BP3D_SOURCE_DIR;
  if (!directory) {
    console.error('Indica la carpeta con los archivos de BodyParts3D: --source <carpeta>');
    process.exit(2);
  }
  for (const file of await generateBody(directory)) {
    console.log(
      `${file.lod.padEnd(6)} ${file.storage_key} · ${(file.size_bytes / 1024 / 1024).toFixed(2)} MiB · ` +
        `${file.triangles} triángulos · sha256 ${file.checksum_sha256}`,
    );
  }
  console.log(`Inventario para import_bodyparts3d_body: ${BODY_DATA_FILE}`);
}
