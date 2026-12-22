/**
 * Genera el esqueleto humano REAL de BodyParts3D 4.0 (CC BY 4.0) en tres niveles de detalle:
 *
 *   - HIGH: las mallas completas de la Release 4.0, comprimidas con Draco;
 *   - MEDIUM y LOW: simplificadas con meshoptimizer y comprimidas con Draco.
 *
 *   pnpm --filter @anatomy-lab/asset-tools generate:skeleton --source <carpeta>
 *
 * La carpeta debe contener, tal como se descargan del archivo oficial
 * (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html), isa_BP3D_4.0_obj_99.zip,
 * isa_inclusion_relation_list.txt e isa_element_parts.txt. Se comprueban sus sumas SHA-256.
 * Los archivos de origen no se versionan; los GLB generados, sí (dev-assets), con su atribución.
 *
 * Escribe los GLB y ATRIBUCION.txt en apps/web/dev-assets/ y el inventario que usa el comando
 * import_bodyparts3d_skeleton (archivos, sumas y nodos con su concepto FMA y su lado).
 * Hay que ejecutarlo con la versión de Node del proyecto (.nvmrc), como el modelo ficticio.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { type Buffer, Document, Logger, type Material } from '@gltf-transform/core';
import { dedup, draco, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';

import { parseObj } from './bodyparts3d/obj.ts';
import {
  type ElementGroup,
  type HeaderInfo,
  type SkeletonElement,
  selectFiles,
  skeletonInventory,
} from './bodyparts3d/skeleton.ts';
import { BODYPARTS3D, SKELETON_MODIFICATIONS, type SourceFile } from './bodyparts3d/source.ts';
import { inspectGlb, sha256 } from './inspect.ts';
import { createIO } from './io.ts';
import { DEV_ASSETS_DIR, SKELETON_DATA_FILE, SKELETON_STORAGE_PREFIX } from './paths.ts';

export type SkeletonDetail = 'HIGH' | 'MEDIUM' | 'LOW';

/** Simplificación de cada nivel: proporción de vértices objetivo y error máximo relativo. */
const SIMPLIFICATION: Record<SkeletonDetail, { ratio: number; error: number } | null> = {
  HIGH: null,
  MEDIUM: { ratio: 0.35, error: 0.002 },
  LOW: { ratio: 0.1, error: 0.01 },
};

/** Colores sRGB de los materiales (glTF guarda componentes lineales). */
const MATERIALS: Record<ElementGroup, { name: string; color: [number, number, number] }> = {
  BONE: { name: 'hueso', color: [0.89, 0.85, 0.75] },
  COSTAL_CARTILAGE: { name: 'cartilago_costal', color: [0.74, 0.84, 0.88] },
  INTERVERTEBRAL_DISC: { name: 'disco_intervertebral', color: [0.62, 0.77, 0.81] },
};

const srgbToLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

export interface SourceBundle {
  zip: Uint8Array;
  inclusion: string;
  elements: string;
}

export async function readSource(directory: string): Promise<SourceBundle> {
  const read = async (name: SourceFile) => {
    const bytes = new Uint8Array(await readFile(join(directory, name)));
    const expected = BODYPARTS3D.files[name];
    const actual = createHash('sha256').update(bytes).digest('hex');
    if (actual !== expected.sha256) {
      throw new Error(
        `${name}: la suma SHA-256 no coincide con la verificada (${actual} ≠ ${expected.sha256}).`,
      );
    }
    return bytes;
  };
  const decoder = new TextDecoder();
  return {
    zip: await read('isa_BP3D_4.0_obj_99.zip'),
    inclusion: decoder.decode(await read('isa_inclusion_relation_list.txt')),
    elements: decoder.decode(await read('isa_element_parts.txt')),
  };
}

/** Textos OBJ de las mallas seleccionadas, por identificador de archivo. */
export function extractMeshes(source: SourceBundle): Map<string, string> {
  const wanted = selectFiles(source);
  const prefix = 'isa_BP3D_4.0_obj_99/';
  const files = unzipSync(source.zip, {
    filter: (file) =>
      file.name.startsWith(prefix) && wanted.has(file.name.slice(prefix.length, -4)),
  });
  const decoder = new TextDecoder();
  return new Map(
    Object.entries(files).map(([name, bytes]) => [
      name.slice(prefix.length, -4),
      decoder.decode(bytes),
    ]),
  );
}

export function buildSkeleton(meshes: ReadonlyMap<string, string>, source: SourceBundle) {
  const parsed = new Map([...meshes].map(([node, text]) => [node, parseObj(text)]));
  const headers = new Map<string, HeaderInfo>(
    [...parsed].map(([node, mesh]) => [
      node,
      { concept: mesh.header['Concept ID'] ?? '', name: mesh.header['English name'] ?? '' },
    ]),
  );
  const inventory = skeletonInventory(source, headers);

  const document = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  const buffer: Buffer = document.createBuffer();
  const root = document.getRoot();
  root.getAsset().copyright = BODYPARTS3D.attribution;
  root.getAsset().generator = 'ANATOMY LAB 3D asset-pipeline (generate:skeleton)';
  root.setExtras({
    fuente: `${BODYPARTS3D.name} ${BODYPARTS3D.release}`,
    licencia: BODYPARTS3D.license,
    atribucion: BODYPARTS3D.attribution,
    modificaciones: [...SKELETON_MODIFICATIONS],
  });
  const materials = new Map<ElementGroup, Material>();
  for (const [group, spec] of Object.entries(MATERIALS) as [
    ElementGroup,
    (typeof MATERIALS)[ElementGroup],
  ][]) {
    const [r, g, b] = spec.color.map(srgbToLinear) as [number, number, number];
    materials.set(
      group,
      document
        .createMaterial(spec.name)
        .setBaseColorFactor([r, g, b, 1])
        .setMetallicFactor(0)
        .setRoughnessFactor(0.65),
    );
  }
  const scene = document.createScene('esqueleto_bodyparts3d');
  const skeleton = document.createNode('esqueleto');
  scene.addChild(skeleton);
  root.setDefaultScene(scene);
  for (const element of inventory) {
    const mesh = parsed.get(element.node);
    const material = materials.get(element.group);
    if (!mesh || !material) throw new Error(`Falta la malla o el material de ${element.node}.`);
    const accessor = (
      type: 'VEC3' | 'SCALAR',
      array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    ) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const primitive = document
      .createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', mesh.positions))
      .setAttribute('NORMAL', accessor('VEC3', mesh.normals))
      .setIndices(accessor('SCALAR', mesh.indices))
      .setMaterial(material);
    const node = document
      .createNode(element.node)
      .setMesh(document.createMesh(element.node).addPrimitive(primitive))
      .setExtras({ fma: element.fma, nombre: element.name, fmaGenerico: element.genericFma });
    skeleton.addChild(node);
  }
  return { document, inventory };
}

export async function generateGlb(
  meshes: ReadonlyMap<string, string>,
  source: SourceBundle,
  detail: SkeletonDetail,
): Promise<{ bytes: Uint8Array; inventory: SkeletonElement[] }> {
  const io = await createIO();
  const { document, inventory } = buildSkeleton(meshes, source);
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
  return { bytes: await io.writeBinary(document), inventory };
}

export interface GeneratedSkeletonFile {
  lod: SkeletonDetail;
  storage_key: string;
  size_bytes: number;
  checksum_sha256: string;
  compression: string;
  triangles: number;
}

function attributionText(): string {
  return [
    'ANATOMY LAB 3D: esqueleto humano a partir de BodyParts3D',
    '',
    BODYPARTS3D.attribution,
    `Licencia: ${BODYPARTS3D.licenseName} (${BODYPARTS3D.licenseUrl}).`,
    `Fuente: ${BODYPARTS3D.name} Release ${BODYPARTS3D.release} (${BODYPARTS3D.releasedOn}), ${BODYPARTS3D.holder}.`,
    `Archivo: ${BODYPARTS3D.files['isa_BP3D_4.0_obj_99.zip'].url}`,
    `SHA-256: ${BODYPARTS3D.files['isa_BP3D_4.0_obj_99.zip'].sha256} (obtenido el ${BODYPARTS3D.retrievedOn}).`,
    `Publicación: ${BODYPARTS3D.literature}.`,
    '',
    'Modificaciones realizadas por ANATOMY LAB 3D:',
    ...SKELETON_MODIFICATIONS.map((line) => `- ${line}`),
    '',
    'Los nombres en inglés son los nombres preferentes de FMA que asigna BodyParts3D.',
    '',
  ].join('\n');
}

export async function generateSkeleton(directory: string): Promise<GeneratedSkeletonFile[]> {
  const source = await readSource(directory);
  const meshes = extractMeshes(source);
  const files: GeneratedSkeletonFile[] = [];
  let inventory: SkeletonElement[] = [];
  for (const detail of ['HIGH', 'MEDIUM', 'LOW'] as const) {
    const result = await generateGlb(meshes, source, detail);
    inventory = result.inventory;
    const storageKey = `${SKELETON_STORAGE_PREFIX}/esqueleto-${detail.toLowerCase()}.glb`;
    const path = `${DEV_ASSETS_DIR}/${storageKey}`;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, result.bytes);
    const report = await inspectGlb(result.bytes);
    files.push({
      lod: detail,
      storage_key: storageKey,
      size_bytes: result.bytes.byteLength,
      checksum_sha256: sha256(result.bytes),
      compression: 'draco',
      triangles: report.triangles,
    });
  }
  await writeFile(`${DEV_ASSETS_DIR}/${SKELETON_STORAGE_PREFIX}/ATRIBUCION.txt`, attributionText());
  const data = {
    _aviso:
      'Generado por tools/asset-pipeline (pnpm --filter @anatomy-lab/asset-tools generate:skeleton). No editar a mano.',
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
      modifications: [...SKELETON_MODIFICATIONS],
    },
    files,
    nodes: inventory.map((element) => ({
      node: element.node,
      fma: element.fma,
      name: element.name,
      generic_fma: element.genericFma,
      generic_name: element.genericName,
      laterality: element.laterality,
      group: element.group,
    })),
  };
  await mkdir(dirname(SKELETON_DATA_FILE), { recursive: true });
  await writeFile(SKELETON_DATA_FILE, `${JSON.stringify(data, null, 2)}\n`);
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({ options: { source: { type: 'string' } } });
  const directory = values.source ?? process.env.BP3D_SOURCE_DIR;
  if (!directory) {
    console.error('Indica la carpeta con los archivos de BodyParts3D: --source <carpeta>');
    process.exit(2);
  }
  for (const file of await generateSkeleton(directory)) {
    console.log(
      `${file.lod.padEnd(6)} ${file.storage_key} · ${(file.size_bytes / 1024 / 1024).toFixed(2)} MiB · ` +
        `${file.triangles} triángulos · sha256 ${file.checksum_sha256}`,
    );
  }
  console.log(`Inventario para import_bodyparts3d_skeleton: ${SKELETON_DATA_FILE}`);
}
