/**
 * Genera el cuerpo humano de Z-Anatomy (CC BY-SA 4.0, ADR 0038), con la anatomía que
 * BodyParts3D 4.0 no tiene (nervios periféricos, músculos, vasos, ligamentos...) en su propio
 * modelo, en tres niveles de detalle.
 *
 *   pnpm --filter @anatomy-lab/asset-tools generate:zanatomy --source <carpeta>
 *
 * La carpeta es la exportación del modelo de Z-Anatomy (`geometry.bin` e `index.json`) que hace
 * Blender con blender/export_z_anatomy.py; sus sumas SHA-256 se comprueban. Qué objeto entra, su
 * estructura, su lado y su grupo los decide el backend (python manage.py curate_z_anatomy) en
 * z_anatomy_nodes.json: aquí solo se convierte la geometría. Escribe los GLB y ATRIBUCION.txt en
 * apps/web/dev-assets/ y z_anatomy_model.json, que usa el comando import_z_anatomy.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { type Buffer, Document, Logger, type Material } from '@gltf-transform/core';
import { dedup, draco, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

import { GROUP_MATERIALS } from './generate-body.ts';
import type { SkeletonDetail } from './generate-skeleton.ts';
import { inspectGlb, sha256 } from './inspect.ts';
import { createIO } from './io.ts';
import {
  DEV_ASSETS_DIR,
  Z_ANATOMY_DATA_FILE,
  Z_ANATOMY_NODES_FILE,
  Z_ANATOMY_STORAGE_PREFIX,
} from './paths.ts';
import { type ExportedMesh, type ExportEntry, readExportedMesh } from './zanatomy/export.ts';

export interface ZNode {
  node: string;
  name: string;
  laterality: 'LEFT' | 'RIGHT' | 'MIDLINE';
  key: string;
  fma: string;
  term: string;
  group: string;
  system: string;
  regions: string[];
}

interface FileCheck {
  bytes: number;
  sha256: string;
}

export interface ZSource {
  name: string;
  title: string;
  repository: string;
  commit: string;
  committed_on: string;
  retrieved_on: string;
  license: string;
  license_name: string;
  license_url: string;
  license_reference: { name: string; url: string; text_sha256: string };
  holder: string;
  authors: string;
  attribution: string;
  translation: string;
  files: Record<string, FileCheck & { url: string }>;
  blend: { path: string; bytes: number; sha256: string; blender: string; dated: string };
  export: { blender: string; script: string; files: Record<string, FileCheck> };
}

export interface ZNodesFile {
  source: ZSource;
  excluded: Record<string, string>;
  nodes: ZNode[];
}

/** Modificaciones aplicadas al material (las exige CC BY-SA 4.0 y el registro de procedencia). */
export const Z_ANATOMY_MODIFICATIONS = [
  'Exportación del modelo de Blender de Z-Anatomy (Startup.blend, Blender 3.5) con Blender 4.0.2, sin ejecutar sus scripts: la geometría evaluada de cada objeto en coordenadas del mundo, con las curvas (nervios, vasos) convertidas en tubos con su propio grosor.',
  'Selección de los objetos de los sistemas anatómicos: sin etiquetas, regiones de superficie, áreas de inserción ni referencias; sin el sistema nervioso central ni los componentes no comerciales o sin licencia («Brainder», «White matter», oído interno y riñón).',
  'Conversión a glTF binario (GLB), una malla por objeto con el nombre del objeto de Z-Anatomy.',
  'Cambio de ejes (giro de −90° alrededor de X: +Y superior, +Z anterior), sin reflexión ni cambio de escala.',
  'Normales por vértice calculadas por ANATOMY LAB 3D.',
  'Tres niveles de detalle simplificados con meshoptimizer (los tubos de las curvas, también en el alto).',
  'Compresión de la geometría con Draco (KHR_draco_mesh_compression).',
  'Materiales propios por tejido.',
] as const;

/** Simplificación de cada nivel: proporción de vértices y error relativo (null: sin tocar). */
const SIMPLIFICATION: Record<SkeletonDetail, { ratio: number; error: number } | null> = {
  HIGH: null,
  MEDIUM: { ratio: 0.35, error: 0.002 },
  LOW: { ratio: 0.1, error: 0.01 },
};
/** Las curvas de Z-Anatomy llegan muy teseladas: sus tubos se reducen a la mitad más. */
const CURVE_RATIO = 0.5;
const CURVE_ERROR = 0.001;

const srgbToLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

export async function readZNodes(path = Z_ANATOMY_NODES_FILE): Promise<ZNodesFile> {
  return JSON.parse(await readFile(path, 'utf8')) as ZNodesFile;
}

/** Lee y comprueba la exportación; devuelve las mallas de los nodos. */
export async function readExport(
  directory: string,
  source: ZSource,
  nodes: readonly ZNode[],
): Promise<Map<string, ExportedMesh>> {
  const files: Record<string, Uint8Array> = {};
  for (const [name, expected] of Object.entries(source.export.files)) {
    const bytes = new Uint8Array(await readFile(`${directory}/${name}`));
    const actual = sha256(bytes);
    if (actual !== expected.sha256) {
      throw new Error(`${name}: la suma SHA-256 no coincide (${actual} ≠ ${expected.sha256}).`);
    }
    files[name] = bytes;
  }
  const index = JSON.parse(new TextDecoder().decode(files['index.json'])) as {
    objects: ExportEntry[];
  };
  const entries = new Map(index.objects.map((entry) => [entry.name, entry]));
  const geometry = files['geometry.bin']!;
  const meshes = new Map<string, ExportedMesh>();
  for (const node of nodes) {
    const entry = entries.get(node.node);
    if (!entry) throw new Error(`Falta ${node.node} en la exportación.`);
    meshes.set(node.node, readExportedMesh(geometry, entry));
  }
  return meshes;
}

export function buildZAnatomy(
  meshes: ReadonlyMap<string, ExportedMesh>,
  nodes: readonly ZNode[],
  source: ZSource,
) {
  const document = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  const buffer: Buffer = document.createBuffer();
  const root = document.getRoot();
  root.getAsset().copyright = source.attribution;
  root.getAsset().generator = 'ANATOMY LAB 3D asset-pipeline (generate:zanatomy)';
  root.setExtras({
    fuente: `${source.name} (${source.repository}, ${source.commit})`,
    licencia: source.license,
    atribucion: source.attribution,
    modificaciones: [...Z_ANATOMY_MODIFICATIONS],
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
  const scene = document.createScene('cuerpo_z_anatomy');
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
      .setMesh(
        document.createMesh(element.node).addPrimitive(primitive).setExtras({ curva: mesh.curve }),
      )
      .setExtras({ clave: element.key, fma: element.fma, nombre: element.name });
    body.addChild(node);
  }
  return document;
}

export async function generateZAnatomyGlb(
  meshes: ReadonlyMap<string, ExportedMesh>,
  nodes: readonly ZNode[],
  source: ZSource,
  detail: SkeletonDetail,
): Promise<Uint8Array> {
  const io = await createIO();
  const document = buildZAnatomy(meshes, nodes, source);
  document.getRoot().setExtras({ ...document.getRoot().getExtras(), nivelDeDetalle: detail });
  const level = SIMPLIFICATION[detail];
  await MeshoptSimplifier.ready;
  await document.transform(weld());
  for (const mesh of document.getRoot().listMeshes()) {
    const curve = mesh.getExtras().curva === true;
    const ratio = (level?.ratio ?? 1) * (curve ? CURVE_RATIO : 1);
    if (ratio >= 1) continue;
    const error = Math.max(level?.error ?? 0, curve ? CURVE_ERROR : 0);
    for (const primitive of mesh.listPrimitives()) {
      simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio, error });
    }
  }
  await document.transform(
    dedup(),
    prune(),
    draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10 }),
  );
  return io.writeBinary(document);
}

function attributionText(source: ZSource): string {
  return [
    'ANATOMY LAB 3D: cuerpo humano a partir de Z-Anatomy (ADR 0038)',
    '',
    `Atribución: ${source.attribution}`,
    `Licencia: ${source.license_name} (${source.license_url}).`,
    `Fuente: ${source.title}, ${source.repository}, revisión ${source.commit} (${source.committed_on}), obtenida el ${source.retrieved_on}.`,
    `Modelo: ${source.blend.path} (Blender ${source.blend.blender}, ${source.blend.dated}), SHA-256 ${source.blend.sha256}.`,
    `Autores: ${source.authors}.`,
    `${source.translation}.`,
    `Licencia de referencia de Z-Anatomy: ${source.license_reference.name} (${source.license_reference.url}).`,
    '',
    'Modificaciones realizadas por ANATOMY LAB 3D:',
    ...Z_ANATOMY_MODIFICATIONS.map((line) => `- ${line}`),
    '',
    'Este modelo adaptado se distribuye con la misma licencia (CC BY-SA 4.0).',
    'La correspondencia de los objetos con las estructuras usa FMA 5.1.0 (Structural Informatics',
    'Group, University of Washington; CC BY 4.0) y los nombres de los objetos de Z-Anatomy.',
    '',
  ].join('\n');
}

export async function generateZAnatomy(directory: string) {
  const { source, nodes, excluded } = await readZNodes();
  const meshes = await readExport(directory, source, nodes);
  const files = [];
  for (const detail of ['HIGH', 'MEDIUM', 'LOW'] as const) {
    const bytes = await generateZAnatomyGlb(meshes, nodes, source, detail);
    const storageKey = `${Z_ANATOMY_STORAGE_PREFIX}/cuerpo-${detail.toLowerCase()}.glb`;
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
  await writeFile(
    `${DEV_ASSETS_DIR}/${Z_ANATOMY_STORAGE_PREFIX}/ATRIBUCION.txt`,
    attributionText(source),
  );
  const data = {
    _aviso:
      'Generado por tools/asset-pipeline (pnpm --filter @anatomy-lab/asset-tools generate:zanatomy). No editar a mano.',
    source: { ...source, modifications: [...Z_ANATOMY_MODIFICATIONS] },
    excluded: Object.keys(excluded).length,
    files,
    nodes,
  };
  await writeFile(Z_ANATOMY_DATA_FILE, `${JSON.stringify(data, null, 2)}\n`);
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({ options: { source: { type: 'string' } } });
  const directory = values.source ?? process.env.Z_ANATOMY_EXPORT_DIR;
  if (!directory) {
    console.error('Indica la carpeta con la exportación de Z-Anatomy: --source <carpeta>');
    process.exit(2);
  }
  for (const file of await generateZAnatomy(directory)) {
    console.log(
      `${file.lod.padEnd(6)} ${file.storage_key} · ${(file.size_bytes / 1024 / 1024).toFixed(2)} MiB · ` +
        `${file.triangles} triángulos · sha256 ${file.checksum_sha256}`,
    );
  }
  console.log(`Inventario para import_z_anatomy: ${Z_ANATOMY_DATA_FILE}`);
}
