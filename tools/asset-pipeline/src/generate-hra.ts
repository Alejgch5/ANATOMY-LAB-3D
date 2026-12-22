/**
 * Genera el cuerpo femenino del Human Reference Atlas (CC BY 4.0, ADR 0039): las mallas del
 * conjunto «3D Reference Organ Set for United, Female» v1.10 en un modelo propio, en tres niveles
 * de detalle.
 *
 *   pnpm --filter @anatomy-lab/asset-tools generate:hra --source <carpeta>
 *
 * La carpeta es la de la versión v1.10 tal como la publica el CDN del HRA (con
 * `assets/3d-vh-f-united.glb`); su suma SHA-256 se comprueba. Qué malla entra, su estructura, su
 * lado y su grupo los decide el backend (python manage.py curate_hra) en hra_nodes.json: aquí
 * solo se convierte la geometría. Las mallas de contexto (sin identidad) se conservan, sin
 * estructura. Escribe los GLB y ATRIBUCION.txt en apps/web/dev-assets/ y hra_model.json, que
 * usa el comando import_hra.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { type Buffer, Document, Logger, type Material, type Primitive } from '@gltf-transform/core';
import { dedup, draco, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

import { GROUP_MATERIALS } from './generate-body.ts';
import type { SkeletonDetail } from './generate-skeleton.ts';
import { type BakedMesh, bakeNode } from './hra/bake.ts';
import { inspectGlb, sha256 } from './inspect.ts';
import { createIO } from './io.ts';
import { DEV_ASSETS_DIR, HRA_DATA_FILE, HRA_NODES_FILE, HRA_STORAGE_PREFIX } from './paths.ts';
import { vertexNormals } from './zanatomy/export.ts';

export interface HraNode {
  node: string;
  name: string;
  laterality: 'LEFT' | 'RIGHT' | 'MIDLINE';
  key: string;
  fma: string;
  uberon: string;
  crosswalk: string;
  method: string;
  group: string;
  system: string;
  side_from_position: boolean;
}

export interface HraContextNode {
  node: string;
  group: string;
  reason: string;
}

interface FileCheck {
  url: string;
  bytes: number;
  sha256: string;
}

export interface HraSource {
  name: string;
  title: string;
  version: string;
  created_on: string;
  retrieved_on: string;
  landing: string;
  doi: string;
  license: string;
  license_name: string;
  license_url: string;
  publisher: string;
  funder: string;
  authors: string;
  citation: string;
  attribution: string;
  based_on: string;
  files: Record<string, FileCheck>;
  components: Record<string, { title: string; doi: string; origin: string; use: string }>;
}

export interface HraNodesFile {
  source: HraSource;
  excluded: Record<string, string>;
  context: HraContextNode[];
  nodes: HraNode[];
}

const GLB = '3d-vh-f-united.glb';

/** Modificaciones aplicadas al material (CC BY 4.0 pide indicarlas). */
export const HRA_MODIFICATIONS = [
  'Selección de las mallas del conjunto «3D Reference Organ Set for United, Female» v1.10: sin la placenta (colocada fuera del cuerpo), sin el nódulo linfático elaborado con datos de ratón y sin los puntos y superficies de referencia del registro espacial.',
  'Una malla por nodo del HRA, con su mismo nombre, en coordenadas del mundo (se aplican las transformaciones de la jerarquía; los ejes del HRA ya son los del proyecto: +X izquierda del sujeto, +Y superior, +Z anterior, en metros).',
  'Sin colores por vértice, coordenadas de textura ni tangentes; materiales propios por grupo anatómico.',
  'Normales por vértice calculadas por ANATOMY LAB 3D después de soldar los vértices y simplificar (las del HRA, muchas por cara, no se copian).',
  'Tres niveles de detalle simplificados con meshoptimizer según un presupuesto de triángulos por superficie.',
  'Compresión de la geometría con Draco (KHR_draco_mesh_compression).',
] as const;

/**
 * Presupuesto de cada nivel: triángulos por m² de superficie (con un mínimo por malla), la
 * proporción máxima del original y el error relativo máximo de la simplificación.
 */
export const BUDGET: Record<
  SkeletonDetail,
  { density: number; minimum: number; ratio: number; error: number }
> = {
  HIGH: { density: 250_000, minimum: 10_000, ratio: 1, error: 0.001 },
  MEDIUM: { density: 80_000, minimum: 3_000, ratio: 0.35, error: 0.005 },
  LOW: { density: 20_000, minimum: 500, ratio: 0.1, error: 0.02 },
};

/** Proporción de triángulos que conserva una malla en un nivel (1 = sin tocar). */
export function keepRatio(triangles: number, area: number, detail: SkeletonDetail): number {
  const { density, minimum, ratio } = BUDGET[detail];
  if (triangles <= 0) return 1;
  const target = Math.min(triangles * ratio, Math.max(minimum, density * area));
  return Math.min(1, target / triangles);
}

const srgbToLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

export async function readHraNodes(path = HRA_NODES_FILE): Promise<HraNodesFile> {
  return JSON.parse(await readFile(path, 'utf8')) as HraNodesFile;
}

/** Lee y comprueba el GLB del HRA; devuelve la geometría de los nodos pedidos. */
export async function readHraMeshes(
  directory: string,
  source: HraSource,
  names: readonly string[],
): Promise<Map<string, BakedMesh>> {
  const expected = source.files[GLB];
  if (!expected) throw new Error(`Falta ${GLB} en la fuente.`);
  const bytes = new Uint8Array(await readFile(`${directory}/assets/${GLB}`));
  const actual = sha256(bytes);
  if (actual !== expected.sha256) {
    throw new Error(`${GLB}: la suma SHA-256 no coincide (${actual} ≠ ${expected.sha256}).`);
  }
  const io = await createIO();
  const document = await io.readBinary(bytes);
  const byName = new Map(
    document
      .getRoot()
      .listNodes()
      .map((node) => [node.getName(), node]),
  );
  const meshes = new Map<string, BakedMesh>();
  for (const name of names) {
    const node = byName.get(name);
    if (!node) throw new Error(`Falta el nodo ${name} en ${GLB}.`);
    meshes.set(name, bakeNode(node));
  }
  return meshes;
}

export function buildHra(
  meshes: ReadonlyMap<string, BakedMesh>,
  nodes: readonly HraNode[],
  context: readonly HraContextNode[],
  source: HraSource,
) {
  const document = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  const buffer: Buffer = document.createBuffer();
  const root = document.getRoot();
  root.getAsset().copyright = source.attribution;
  root.getAsset().generator = 'ANATOMY LAB 3D asset-pipeline (generate:hra)';
  root.setExtras({
    fuente: `${source.title} ${source.version} (${source.doi})`,
    licencia: source.license,
    atribucion: source.attribution,
    modificaciones: [...HRA_MODIFICATIONS],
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
  const scene = document.createScene('cuerpo_femenino_hra');
  const body = document.createNode('cuerpo_femenino');
  scene.addChild(body);
  root.setDefaultScene(scene);
  const elements = [
    ...nodes.map((node) => ({
      node: node.node,
      group: node.group,
      extras: { clave: node.key, fma: node.fma, uberon: node.uberon, nombre: node.name },
    })),
    ...context.map((node) => ({ node: node.node, group: node.group, extras: { contexto: true } })),
  ].sort((a, b) => a.node.localeCompare(b.node, 'en'));
  for (const element of elements) {
    const mesh = meshes.get(element.node);
    if (!mesh) throw new Error(`Falta la malla de ${element.node}.`);
    const accessor = (
      type: 'VEC3' | 'SCALAR',
      array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    ) => document.createAccessor().setType(type).setArray(array.slice()).setBuffer(buffer);
    // Sin normales: las del HRA son por cara en muchas mallas e impedirían soldar los vértices
    // y simplificar; se calculan por vértice después de simplificar.
    const primitive = document
      .createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', mesh.positions))
      .setIndices(accessor('SCALAR', mesh.indices))
      .setMaterial(material(element.group));
    const node = document
      .createNode(element.node)
      .setMesh(
        document
          .createMesh(element.node)
          .addPrimitive(primitive)
          .setExtras({ superficie: mesh.area }),
      )
      .setExtras(element.extras);
    body.addChild(node);
  }
  return document;
}

/** Normales por vértice de la malla ya soldada y simplificada (como el resto de modelos). */
function setVertexNormals(document: Document, primitive: Primitive): void {
  const position = primitive.getAttribute('POSITION');
  const indices = primitive.getIndices();
  if (!position || !indices) throw new Error('Primitiva sin posiciones o sin índices.');
  const positions = new Float32Array(position.getArray() as Float32Array);
  const order = Uint32Array.from(indices.getArray() as ArrayLike<number>);
  primitive.setAttribute(
    'NORMAL',
    document
      .createAccessor()
      .setType('VEC3')
      .setArray(vertexNormals(positions, order))
      .setBuffer(position.getBuffer()),
  );
}

export async function generateHraGlb(
  meshes: ReadonlyMap<string, BakedMesh>,
  nodes: readonly HraNode[],
  context: readonly HraContextNode[],
  source: HraSource,
  detail: SkeletonDetail,
): Promise<Uint8Array> {
  const io = await createIO();
  const document = buildHra(meshes, nodes, context, source);
  document.getRoot().setExtras({ ...document.getRoot().getExtras(), nivelDeDetalle: detail });
  await MeshoptSimplifier.ready;
  await document.transform(weld());
  const { error } = BUDGET[detail];
  for (const mesh of document.getRoot().listMeshes()) {
    const area = Number(mesh.getExtras().superficie ?? 0);
    for (const primitive of mesh.listPrimitives()) {
      const triangles = (primitive.getIndices()?.getCount() ?? 0) / 3;
      const ratio = keepRatio(triangles, area, detail);
      if (ratio < 1) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio, error });
      setVertexNormals(document, primitive);
    }
    mesh.setExtras({});
  }
  await document.transform(
    dedup(),
    prune(),
    draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10 }),
  );
  return io.writeBinary(document);
}

function attributionText(source: HraSource): string {
  const components = Object.values(source.components).map(
    (component) => `- ${component.title} (${component.doi}): ${component.origin} ${component.use}`,
  );
  return [
    'ANATOMY LAB 3D: cuerpo femenino a partir del Human Reference Atlas (ADR 0039)',
    '',
    `Atribución: ${source.attribution}`,
    `Licencia: ${source.license_name} (${source.license_url}).`,
    `Fuente: ${source.title} ${source.version} (${source.created_on}), ${source.name}; ${source.landing}; obtenida el ${source.retrieved_on}.`,
    `Autoría: ${source.authors}. Publica: ${source.publisher}. Financia: ${source.funder}.`,
    `Cita: ${source.citation}`,
    `Basado en: ${source.based_on}.`,
    `Archivo: ${source.files[GLB]?.url} (SHA-256 ${source.files[GLB]?.sha256}).`,
    '',
    'Componentes con otro origen (fichas del HRA, CC BY 4.0):',
    ...components,
    '',
    'Modificaciones realizadas por ANATOMY LAB 3D:',
    ...HRA_MODIFICATIONS.map((line) => `- ${line}`),
    '',
    'La correspondencia de las mallas con las estructuras usa el crosswalk del propio conjunto,',
    'Uberon v20261105 (copia del HRA, CC BY 4.0) y FMA 5.1.0 (Structural Informatics Group,',
    'University of Washington; CC BY 4.0).',
    '',
  ].join('\n');
}

export async function generateHra(directory: string) {
  const { source, nodes, context, excluded } = await readHraNodes();
  const meshes = await readHraMeshes(directory, source, [
    ...nodes.map((node) => node.node),
    ...context.map((node) => node.node),
  ]);
  const files = [];
  for (const detail of ['HIGH', 'MEDIUM', 'LOW'] as const) {
    const bytes = await generateHraGlb(meshes, nodes, context, source, detail);
    const storageKey = `${HRA_STORAGE_PREFIX}/cuerpo-femenino-${detail.toLowerCase()}.glb`;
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
    `${DEV_ASSETS_DIR}/${HRA_STORAGE_PREFIX}/ATRIBUCION.txt`,
    attributionText(source),
  );
  const data = {
    _aviso:
      'Generado por tools/asset-pipeline (pnpm --filter @anatomy-lab/asset-tools generate:hra). No editar a mano.',
    source: { ...source, modifications: [...HRA_MODIFICATIONS] },
    excluded: Object.keys(excluded).length,
    context: context.map((node) => node.node),
    files,
    nodes,
  };
  await writeFile(HRA_DATA_FILE, `${JSON.stringify(data, null, 2)}\n`);
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({ options: { source: { type: 'string' } } });
  const directory = values.source ?? process.env.HRA_SOURCE_DIR;
  if (!directory) {
    console.error('Indica la carpeta de la versión v1.10 del HRA: --source <carpeta>');
    process.exit(2);
  }
  for (const file of await generateHra(directory)) {
    console.log(
      `${file.lod.padEnd(6)} ${file.storage_key} · ${(file.size_bytes / 1024 / 1024).toFixed(2)} MiB · ` +
        `${file.triangles} triángulos · sha256 ${file.checksum_sha256}`,
    );
  }
  console.log(`Inventario para import_hra: ${HRA_DATA_FILE}`);
}
