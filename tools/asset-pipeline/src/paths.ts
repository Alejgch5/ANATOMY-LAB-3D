import { fileURLToPath } from 'node:url';

/** Raíz del monorepositorio (tools/asset-pipeline/src → ../../..). */
export const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

/** Archivos que la web sirve solo en desarrollo y pruebas (nunca en el build). */
export const DEV_ASSETS_DIR = `${REPO_ROOT}apps/web/dev-assets`;

/** Clave de almacenamiento del activo ficticio (la misma que usa el comando de datos). */
export const FICTITIOUS_STORAGE_PREFIX = 'ficticio/brazo/v1';

/** Datos del modelo para seed_fictitious_content (tamaños, sumas y nodos mapeados). */
export const SEED_DATA_FILE = `${REPO_ROOT}apps/backend/apps/anatomy/management/commands/fictitious_model.json`;
