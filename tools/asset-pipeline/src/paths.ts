import { fileURLToPath } from 'node:url';

/** Raíz del monorepositorio (tools/asset-pipeline/src → ../../..). */
export const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

/** Archivos que la web sirve solo en desarrollo y pruebas (nunca en el build). */
export const DEV_ASSETS_DIR = `${REPO_ROOT}apps/web/dev-assets`;

/** Clave de almacenamiento del activo ficticio (la misma que usa el comando de datos). */
export const FICTITIOUS_STORAGE_PREFIX = 'ficticio/brazo/v1';

/** Datos del modelo para seed_fictitious_content (tamaños, sumas y nodos mapeados). */
export const SEED_DATA_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/management/commands/fictitious_model.json`;

/** Esqueleto real de BodyParts3D (CC BY 4.0): clave de almacenamiento de sus archivos. */
export const SKELETON_STORAGE_PREFIX = 'bodyparts3d/esqueleto/v1';

/** Inventario del esqueleto para import_bodyparts3d_skeleton (archivos, sumas y nodos). */
export const SKELETON_DATA_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/data/bodyparts3d/skeleton_model.json`;

/** Cuerpo completo de BodyParts3D (CC BY 4.0, ADR 0037): clave de almacenamiento. */
export const BODY_STORAGE_PREFIX = 'bodyparts3d/cuerpo/v1';

/** Inventario de nodos que genera curate_bodyparts3d_body (entrada de generate:body). */
export const BODY_NODES_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/data/bodyparts3d/body_nodes.json`;

/** Inventario del cuerpo completo para import_bodyparts3d_body (archivos, sumas y nodos). */
export const BODY_DATA_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/data/bodyparts3d/body_model.json`;

/** Cuerpo humano de Z-Anatomy (CC BY-SA 4.0, ADR 0038): clave de almacenamiento. */
export const Z_ANATOMY_STORAGE_PREFIX = 'z-anatomy/cuerpo/v1';

/** Inventario de nodos que genera curate_z_anatomy (entrada de generate:zanatomy). */
export const Z_ANATOMY_NODES_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/data/z_anatomy/z_anatomy_nodes.json`;

/** Inventario del modelo de Z-Anatomy para import_z_anatomy (archivos, sumas y nodos). */
export const Z_ANATOMY_DATA_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/data/z_anatomy/z_anatomy_model.json`;

/** Cuerpo femenino del Human Reference Atlas (CC BY 4.0, ADR 0039): clave de almacenamiento. */
export const HRA_STORAGE_PREFIX = 'hra/cuerpo-femenino/v1';

/** Inventario de nodos que genera curate_hra (entrada de generate:hra). */
export const HRA_NODES_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/data/hra/hra_nodes.json`;

/** Inventario del modelo del HRA para import_hra (archivos, sumas y nodos). */
export const HRA_DATA_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/data/hra/hra_model.json`;
