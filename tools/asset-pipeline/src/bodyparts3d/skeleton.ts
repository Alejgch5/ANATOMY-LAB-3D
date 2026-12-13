/**
 * Inventario del esqueleto a partir de las listas de BodyParts3D 4.0 (árbol IS-A de FMA).
 *
 * Qué entra, y por qué (todo se comprueba contra los propios datos):
 *
 * - todas las mallas bajo «bone organ» (FMA5018): 203 archivos de hueso;
 * - las mallas bajo «costal cartilage» (FMA7591, 14) y «intervertebral disk» (FMA10446, 23),
 *   que forman parte del esqueleto articulado;
 * - las tres partes del esternón (manubrio, cuerpo y apófisis xifoides), que BodyParts3D
 *   clasifica como zonas del esternón y no como «bone organ»: se agrupan en el esternón.
 *
 * Qué se excluye: FJ2772, segunda malla del hueso hioides, geométricamente idéntica a FJ3201
 * (misma lista de vértices y caras; lo comprueba la prueba de regeneración).
 *
 * Cada malla se asigna a su concepto genérico (ADR 0015: el lado va en el mapeo): «Left femur»
 * (FMA24475) es un «femur» (FMA9611) con lateralidad izquierda.
 */

export type Laterality = 'LEFT' | 'RIGHT' | 'MIDLINE';
export type ElementGroup = 'BONE' | 'COSTAL_CARTILAGE' | 'INTERVERTEBRAL_DISC';

export interface SkeletonElement {
  /** Nombre del nodo en el GLB: el identificador del archivo de BodyParts3D (estable). */
  node: string;
  /** Concepto FMA de la malla y su nombre en inglés (nombre preferente de FMA). */
  fma: string;
  name: string;
  /** Concepto genérico (sin lado) al que se mapea la malla. */
  genericFma: string;
  genericName: string;
  laterality: Laterality;
  group: ElementGroup;
}

export interface HeaderInfo {
  concept: string;
  name: string;
}

export const ROOTS: Record<ElementGroup, string> = {
  BONE: 'FMA5018',
  COSTAL_CARTILAGE: 'FMA7591',
  INTERVERTEBRAL_DISC: 'FMA10446',
};

/** Partes del esternón (zonas en BodyParts3D) y el esternón al que pertenecen. */
export const STERNUM = { fma: 'FMA7485', name: 'sternum' } as const;
export const STERNUM_PARTS: Record<string, string> = {
  FJ3290: 'FMA7486', // manubrium
  FJ3178: 'FMA7487', // body of sternum
  FJ3153: 'FMA7488', // xiphoid process
};

/** Mallas excluidas con su motivo (documentado en el registro de procedencia). */
export const EXCLUDED: Record<string, string> = {
  FJ2772: 'Duplicado geométrico exacto de FJ3201 (hueso hioides).',
};

interface Lists {
  /** isa_inclusion_relation_list.txt */
  inclusion: string;
  /** isa_element_parts.txt */
  elements: string;
}

function rows(text: string): string[][] {
  return text
    .split('\n')
    .slice(1)
    .map((line) => line.replace(/\r$/, ''))
    .filter(Boolean)
    .map((line) => line.split('\t'));
}

export function lateralityOf(name: string): Laterality {
  if (/\bleft\b/i.test(name)) return 'LEFT';
  if (/\bright\b/i.test(name)) return 'RIGHT';
  return 'MIDLINE';
}

interface Tree {
  children: Map<string, string[]>;
  parents: Map<string, string[]>;
  names: Map<string, string>;
  elements: Map<string, Set<string>>;
}

function readTree(lists: Lists): Tree {
  const children = new Map<string, string[]>();
  const parents = new Map<string, string[]>();
  const names = new Map<string, string>();
  for (const [parent = '', parentName = '', child = '', childName = ''] of rows(lists.inclusion)) {
    children.set(parent, [...(children.get(parent) ?? []), child]);
    parents.set(child, [...(parents.get(child) ?? []), parent]);
    names.set(parent, parentName);
    names.set(child, childName);
  }
  const elements = new Map<string, Set<string>>();
  for (const [concept = '', name = '', file = ''] of rows(lists.elements)) {
    if (!elements.has(concept)) elements.set(concept, new Set());
    elements.get(concept)?.add(file);
    if (!names.has(concept)) names.set(concept, name);
  }
  return { children, parents, names, elements };
}

/** Archivos de malla del esqueleto y su grupo, solo a partir de las listas. */
export function selectFiles(lists: Lists): Map<string, ElementGroup> {
  const { children, elements } = readTree(lists);
  const filesUnder = (root: string): Set<string> => {
    const out = new Set<string>();
    const stack = [root];
    while (stack.length > 0) {
      const concept = stack.pop() ?? '';
      for (const file of elements.get(concept) ?? []) out.add(file);
      stack.push(...(children.get(concept) ?? []));
    }
    return out;
  };
  const selected = new Map<string, ElementGroup>();
  for (const group of ['BONE', 'COSTAL_CARTILAGE', 'INTERVERTEBRAL_DISC'] as const) {
    for (const file of filesUnder(ROOTS[group])) if (!selected.has(file)) selected.set(file, group);
  }
  for (const file of Object.keys(STERNUM_PARTS)) selected.set(file, 'BONE');
  for (const file of Object.keys(EXCLUDED)) selected.delete(file);
  return selected;
}

export function skeletonInventory(
  lists: Lists,
  headers: ReadonlyMap<string, HeaderInfo>,
): SkeletonElement[] {
  const { parents, names } = readTree(lists);
  const generic = (concept: string, name: string): { fma: string; name: string } => {
    if (lateralityOf(name) === 'MIDLINE') return { fma: concept, name: names.get(concept) ?? name };
    const target = name
      .replace(/\b(left|right)\s+/gi, '')
      .trim()
      .toLowerCase();
    const parent = (parents.get(concept) ?? []).find(
      (candidate) => names.get(candidate)?.toLowerCase() === target,
    );
    if (!parent) throw new Error(`Sin concepto genérico para ${concept} (${name}).`);
    return { fma: parent, name: names.get(parent) ?? target };
  };

  return [...selectFiles(lists).entries()]
    .map(([node, group]): SkeletonElement => {
      const header = headers.get(node);
      if (!header) throw new Error(`Falta la malla ${node} en el archivo de BodyParts3D.`);
      const sternumPart = STERNUM_PARTS[node];
      if (sternumPart && header.concept !== sternumPart) {
        throw new Error(`${node} no es la parte del esternón esperada (${header.concept}).`);
      }
      const target = sternumPart ? STERNUM : generic(header.concept, header.name);
      return {
        node,
        fma: header.concept,
        name: header.name,
        genericFma: target.fma,
        genericName: target.name,
        laterality: lateralityOf(header.name),
        group,
      };
    })
    .sort((a, b) => a.node.localeCompare(b.node, 'en'));
}
