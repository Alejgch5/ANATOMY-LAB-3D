import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { describe, expect, it } from 'vitest';

import { ObjFormatError, parseObj } from '../src/bodyparts3d/obj.ts';
import { EXCLUDED, lateralityOf, STERNUM, STERNUM_PARTS } from '../src/bodyparts3d/skeleton.ts';
import { BODYPARTS3D } from '../src/bodyparts3d/source.ts';
import { generateGlb, extractMeshes, readSource } from '../src/generate-skeleton.ts';
import { createIO } from '../src/io.ts';
import { inspectGlb, sha256 } from '../src/inspect.ts';
import { DEV_ASSETS_DIR, SKELETON_DATA_FILE } from '../src/paths.ts';

interface SkeletonData {
  source: { attribution: string; files: Record<string, { sha256: string }> };
  files: {
    lod: 'HIGH' | 'MEDIUM' | 'LOW';
    storage_key: string;
    size_bytes: number;
    checksum_sha256: string;
    triangles: number;
  }[];
  nodes: {
    node: string;
    fma: string;
    name: string;
    generic_fma: string;
    generic_name: string;
    laterality: string;
    group: string;
  }[];
}

const data = JSON.parse(await readFile(SKELETON_DATA_FILE, 'utf8')) as SkeletonData;

/** Versión mayor de Node del proyecto (.nvmrc): la única con la que se exige regenerar igual. */
const NODE_MAJOR = (await readFile(new URL('../../../.nvmrc', import.meta.url), 'utf8')).trim();

const OBJ = `#
# File ID : FJ0001
# Concept ID : FMA1
# English name : Left example bone
#
v 10 20 30
v 0 0 0
v 10 0 0
v 0 20 0
vn 0 0 2
vn 0 -1 0
vn 1 0 0
vn 0 1 0
f 2//2 3//3 1//1 4//4
`;

describe('lector OBJ de BodyParts3D', () => {
  it('lee la cabecera y convierte milímetros y ejes (X izquierda, Y superior, Z anterior)', () => {
    const mesh = parseObj(OBJ);
    expect(mesh.header).toMatchObject({
      'File ID': 'FJ0001',
      'Concept ID': 'FMA1',
      'English name': 'Left example bone',
    });
    // (10, 20, 30) mm en BodyParts3D → (0,010, 0,030, −0,020) m en el proyecto.
    expect([...mesh.positions.slice(0, 3)]).toEqual([
      Math.fround(0.01),
      Math.fround(0.03),
      Math.fround(-0.02),
    ]);
    // Las normales giran igual y quedan unitarias; −Y (anterior) pasa a +Z.
    expect([...mesh.normals.slice(0, 3)]).toEqual([0, 1, -0]);
    expect([...mesh.normals.slice(3, 6)]).toEqual([0, 0, 1]);
    // Un cuadrilátero se divide en dos triángulos en abanico.
    expect([...mesh.indices]).toEqual([1, 2, 0, 1, 0, 3]);
  });

  it('rechaza normales que no van alineadas con su vértice o que faltan', () => {
    expect(() =>
      parseObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nvn 0 0 1\nvn 0 0 1\nvn 0 0 1\nf 1//2 2//2 3//3\n'),
    ).toThrow(ObjFormatError);
    expect(() => parseObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n')).toThrow(ObjFormatError);
  });

  it('deduce el lado del nombre de FMA', () => {
    expect(lateralityOf('Left femur')).toBe('LEFT');
    expect(lateralityOf('Distal phalanx of right thumb')).toBe('RIGHT');
    expect(lateralityOf('Sacrum')).toBe('MIDLINE');
  });
});

describe('esqueleto real de BodyParts3D 4.0', () => {
  it('el inventario tiene 242 mallas únicas agrupadas en 147 estructuras genéricas', () => {
    const nodes = data.nodes.map((item) => item.node);
    expect(new Set(nodes).size).toBe(242);
    expect(new Set(data.nodes.map((item) => item.generic_fma)).size).toBe(147);
    const groups = data.nodes.reduce<Record<string, number>>(
      (count, item) => ({ ...count, [item.group]: (count[item.group] ?? 0) + 1 }),
      {},
    );
    expect(groups).toEqual({ BONE: 205, COSTAL_CARTILAGE: 14, INTERVERTEBRAL_DISC: 23 });
    for (const excluded of Object.keys(EXCLUDED)) expect(nodes).not.toContain(excluded);
  });

  it('cada malla conserva su concepto FMA, y el lado coincide con el nombre de la fuente', () => {
    for (const item of data.nodes) {
      expect(item.node, item.name).toMatch(/^FJ\d+$/);
      expect(item.fma).toMatch(/^FMA\d+$/);
      expect(item.laterality).toBe(lateralityOf(item.name));
      if (item.laterality === 'MIDLINE' && !STERNUM_PARTS[item.node]) {
        expect(item.generic_fma).toBe(item.fma);
      }
    }
    const femur = data.nodes.filter((item) => item.generic_fma === 'FMA9611');
    expect(femur.map((item) => [item.name, item.laterality]).sort()).toEqual([
      ['Left femur', 'LEFT'],
      ['Right femur', 'RIGHT'],
    ]);
    const sternum = data.nodes.filter((item) => item.generic_fma === STERNUM.fma);
    expect(sternum.map((item) => item.node).sort()).toEqual(Object.keys(STERNUM_PARTS).sort());
  });

  it('los GLB publicados coinciden con el inventario (tamaño, SHA-256, nodos y atribución)', async () => {
    const io = await createIO();
    const expected = new Set(data.nodes.map((item) => item.node));
    let previous = Number.POSITIVE_INFINITY;
    for (const file of data.files) {
      const bytes = new Uint8Array(await readFile(`${DEV_ASSETS_DIR}/${file.storage_key}`));
      expect(bytes.byteLength, file.lod).toBe(file.size_bytes);
      expect(sha256(bytes), file.lod).toBe(file.checksum_sha256);
      const report = await inspectGlb(bytes);
      expect(report.triangles, file.lod).toBe(file.triangles);
      expect(report.copyright).toBe(BODYPARTS3D.attribution);
      expect(new Set(report.meshNodes)).toEqual(expected);
      // Cada nivel tiene menos triángulos que el anterior.
      expect(file.triangles).toBeLessThan(previous);
      previous = file.triangles;
      // Altura de un adulto (≈ 1,7 m) en +Y y el lado izquierdo en +X.
      const document = await io.readBinary(bytes);
      expect(report.bounds?.max[1]).toBeGreaterThan(1.6);
      const femur = document
        .getRoot()
        .listNodes()
        .find((node) => node.getName() === 'FJ3259');
      const positions = femur?.getMesh()?.listPrimitives()[0]?.getAttribute('POSITION');
      expect(positions?.getMin([0, 0, 0])[0]).toBeGreaterThan(0);
    }
    expect(data.source.attribution).toBe(BODYPARTS3D.attribution);
    const notice = await readFile(
      `${DEV_ASSETS_DIR}/bodyparts3d/esqueleto/v1/ATRIBUCION.txt`,
      'utf8',
    );
    expect(notice).toContain(BODYPARTS3D.attribution);
    expect(notice).toContain(BODYPARTS3D.licenseUrl);
  });

  // Las fuentes (143 MB) no se versionan: con ellas en BP3D_SOURCE_DIR y la versión de Node de
  // .nvmrc, regenerar produce exactamente los mismos bytes.
  const sourceDir = process.env.BP3D_SOURCE_DIR ?? '';
  const canRegenerate =
    Boolean(sourceDir) &&
    existsSync(join(sourceDir, 'isa_BP3D_4.0_obj_99.zip')) &&
    process.versions.node.split('.')[0] === NODE_MAJOR;
  it.runIf(canRegenerate)(
    'regenerar con las fuentes verificadas da los mismos bytes',
    async () => {
      const source = await readSource(sourceDir);
      const meshes = extractMeshes(source);
      // El duplicado excluido es idéntico a la malla que se conserva (sin la cabecera).
      const zipped = unzipSync(source.zip, {
        filter: (file) => /\/(FJ2772|FJ3201)\.obj$/.test(file.name),
      });
      const body = (name: string) =>
        new TextDecoder()
          .decode(zipped[`isa_BP3D_4.0_obj_99/${name}.obj`])
          .split('\n')
          .filter((line) => !line.startsWith('#'))
          .join('\n');
      expect(body('FJ2772')).not.toBe('');
      expect(body('FJ2772')).toBe(body('FJ3201'));
      for (const file of data.files) {
        const { bytes } = await generateGlb(meshes, source, file.lod);
        expect(sha256(bytes), file.lod).toBe(file.checksum_sha256);
      }
    },
    300_000,
  );
});
