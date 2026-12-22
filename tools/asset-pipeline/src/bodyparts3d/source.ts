/**
 * Datos de la fuente BodyParts3D, verificados en su archivo oficial el 13-12-2026
 * (páginas de descarga, licencia y README). Si cambia algún archivo de origen, la suma
 * SHA-256 deja de coincidir y la generación se detiene.
 */
export const BODYPARTS3D = {
  name: 'BodyParts3D',
  release: '4.0',
  /** Fecha de la Release 4.0 según el historial del README oficial. */
  releasedOn: '2013-06-19',
  holder:
    'Database Center for Life Science (DBCLS), Research Organization of Information and Systems',
  homepage: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html',
  license: 'CC BY 4.0',
  licenseName: 'Creative Commons Attribution 4.0 International',
  licenseUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html',
  /** Texto de atribución exigido por la licencia de la base de datos. */
  attribution:
    'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International',
  /** Publicación indicada en el README oficial. */
  literature:
    'Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K. BodyParts3D: 3D structure database for anatomical concepts. Nucleic Acids Res. 2008. PMID: 18835852',
  pmid: '18835852',
  retrievedOn: '2026-12-13',
  files: {
    'isa_BP3D_4.0_obj_99.zip': {
      url: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip',
      bytes: 142717267,
      sha256: 'ac7d9ab0b3d75b4c75445f0f39e3782f309bbb321d2191f449773107ae504793',
    },
    'isa_inclusion_relation_list.txt': {
      url: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_inclusion_relation_list.txt',
      bytes: 207664,
      sha256: '26e7d818e03a8c909fe09c561f38d0d513423c87681f9450a803bc38f5b07564',
    },
    'isa_element_parts.txt': {
      url: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_element_parts.txt',
      bytes: 1142159,
      sha256: 'a3de74423f943b0d724ae8f59b3a817f87c423a544f8db98113b1980817cbeaf',
    },
  },
} as const;

export type SourceFile = keyof typeof BODYPARTS3D.files;

/** Modificaciones aplicadas al material (las exige la licencia y el registro de procedencia). */
export const SKELETON_MODIFICATIONS = [
  'Conversión de Wavefront OBJ a glTF binario (GLB), una malla por nodo con el identificador de su archivo (FJxxxx).',
  'Cambio de ejes (giro de −90° alrededor de X: +Y superior, +Z anterior) y de unidades (milímetros a metros), sin reflexión.',
  'Tres niveles de detalle: alto con las mallas completas de la Release 4.0 y medio y bajo simplificados con meshoptimizer.',
  'Compresión de la geometría con Draco (KHR_draco_mesh_compression).',
  'Materiales propios por tejido (hueso, cartílago costal y disco intervertebral).',
  'Exclusión de FJ2772, duplicado geométrico exacto de FJ3201 (hueso hioides).',
] as const;

/** Modificaciones del cuerpo completo (ADR 0037). */
export const BODY_MODIFICATIONS = [
  'Conversión de Wavefront OBJ a glTF binario (GLB), una malla por nodo con el identificador de su archivo (FJxxxx).',
  'Cambio de ejes (giro de −90° alrededor de X: +Y superior, +Z anterior) y de unidades (milímetros a metros), sin reflexión.',
  'Tres niveles de detalle: alto con las mallas completas de la Release 4.0 y medio y bajo simplificados con meshoptimizer.',
  'Compresión de la geometría con Draco (KHR_draco_mesh_compression).',
  'Materiales propios por grupo anatómico (hueso, músculo, arteria, vena, nervio, órganos...).',
  'Exclusión de cinco archivos que duplican exactamente la geometría de otro del mismo concepto (FJ2772, FJ2013, FJ2386, FJ2394 y FJ2769; detalle en body_model.json).',
] as const;
