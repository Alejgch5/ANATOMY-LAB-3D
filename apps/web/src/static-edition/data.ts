/**
 * Datos de la edición estática: los archivos que escribe `manage.py export_static_edition`
 * (respuestas de la API y, aparte, lo necesario para filtrar). Se descargan al primer uso y
 * se guardan en memoria.
 */

export type Json = Record<string, unknown>;

/** Listado completo, en el orden de la API, con datos auxiliares alineados por posición. */
export interface Collection<Aux> {
  fields: string[];
  items: Json[];
  aux: Aux[];
}

/** texto de búsqueda, sistemas, regiones, tipo, capa, código y padres. */
export type StructureAux = [string, string[], string[], string, string, string, string[]];
/** letra inicial y texto normalizado. */
export type TermAux = [string, string];
/** tipo, región, capa y estructuras con un nodo verificado. */
export type AssetAux = [string, string, string, string[]];
/** tipo, nivel, región, estructuras y texto de búsqueda. */
export type ActivityAux = [string, string, string, string[], string];
/** título, autores y tipo. */
export type SourceAux = [string, string, string];

export interface ExportIndex {
  format: number;
  exported_on: string;
  shards: number;
  assets_base_url: string;
  counts: Record<string, number>;
}

export interface ErrorBodies {
  not_found: Json;
  invalid_page: Json;
}

export interface Catalogs {
  systems: unknown;
  regions: unknown;
  region_tree: [string, string][];
  terms_index: Record<string, unknown>;
  plans: unknown;
  assessments: Json[];
  errors: Record<'es' | 'en', ErrorBodies>;
}

export interface StructureFiles {
  card: Json;
  relations: Json[];
  assets: unknown;
}

export interface Activities extends Collection<ActivityAux> {
  details: Record<string, Json>;
}

export interface Sources extends Collection<SourceAux> {
  details: Record<string, Json>;
}

/** Formato de exportación que entiende esta versión de la web. */
export const EXPORT_FORMAT = 1;

export interface DataSource {
  load<T>(path: string): Promise<T>;
}

/** Lee los archivos de `base` (p. ej., ./datos/) con el fetch original del navegador. */
export function createDataSource(base: URL, fetchImpl: typeof fetch): DataSource {
  const cache = new Map<string, Promise<unknown>>();
  return {
    load<T>(path: string): Promise<T> {
      let pending = cache.get(path);
      if (!pending) {
        pending = fetchImpl(new URL(path, base)).then(async (response) => {
          if (!response.ok) {
            throw new Error(`No se pudo leer ${path} (${response.status}).`);
          }
          return response.json() as Promise<unknown>;
        });
        // Un fallo (p. ej., sin red) no se queda guardado: el siguiente intento lo repite.
        pending.catch(() => cache.delete(path));
        cache.set(path, pending);
      }
      return pending as Promise<T>;
    },
  };
}

/** Archivo de fichas de una estructura: los dos primeros dígitos hexadecimales del UUID. */
export function cardFile(structureId: string, shards: number): string {
  const shard = Number.parseInt(structureId.slice(0, 2), 16) % shards;
  return `fichas/${String(shard).padStart(3, '0')}.json`;
}
