/**
 * API de solo lectura de la edición estática (ADR 0056). Responde a las peticiones GET de
 * /api/v1 que hace la web con los datos exportados del backend, aplicando los mismos filtros,
 * búsqueda y paginación que sus vistas. Lo que necesita el servidor (cuentas, progreso,
 * cursos, evaluaciones, pagos y cualquier escritura) contesta 503 con un aviso.
 */
import {
  cardFile,
  EXPORT_FORMAT,
  type Activities,
  type ActivityAux,
  type AssetAux,
  type Catalogs,
  type Collection,
  type DataSource,
  type ExportIndex,
  type Json,
  type SourceAux,
  type Sources,
  type StructureAux,
  type StructureFiles,
  type TermAux,
} from './data';
import { glossaryKey, normalizeSearch, words } from './normalize';
import { paginate } from './pagination';
import { similarity, wordSimilar, wordSimilarity } from './trigram';

const API_PREFIX = '/api/v1/';
const UUID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
const SLUG = '([-a-zA-Z0-9_]+)';
/** FUZZY_MIN_LENGTH del backend: los términos más cortos solo coinciden como texto exacto. */
const FUZZY_MIN_LENGTH = 4;
/** Segmento de la URL de cada tipo de actividad (apps/learning/urls.py). */
const KINDS: Readonly<Record<string, string>> = {
  lessons: 'LESSON',
  tours: 'TOUR',
  dissections: 'DISSECTION',
  cases: 'CASE',
};

/** Código de error de lo que la edición estática no puede hacer. */
export const NEEDS_SERVER_CODE = 'static_edition';
const NEEDS_SERVER: Readonly<Record<Language, string>> = {
  es: 'La edición estática no tiene servidor: esta función necesita la plataforma completa.',
  en: 'The static edition has no server: this feature needs the full platform.',
};

type Language = 'es' | 'en';

interface Context {
  url: URL;
  language: Language;
  match: RegExpExecArray;
}

type Handler = (context: Context) => Promise<Response>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** ¿Va a la API del backend? (La web la pide en el mismo origen: /api/v1/…) */
export function isApiUrl(url: URL): boolean {
  return url.pathname.startsWith(API_PREFIX);
}

/** Filtro de texto de django-filter: el último valor, sin espacios alrededor. */
function single(url: URL, name: string): string {
  return (url.searchParams.getAll(name).at(-1) ?? '').trim();
}

/** Filtro de varios valores (MultipleChoiceFilter): ?type=A&type=B. */
function multiple(url: URL, name: string): string[] {
  return url.searchParams.getAll(name).filter(Boolean);
}

/** Cada elemento con sus datos auxiliares (la exportación los alinea por posición). */
function rows<Aux>({ items, aux }: Collection<Aux>): { item: Json; aux: Aux }[] {
  if (items.length !== aux.length) {
    throw new Error('Datos de la edición estática incoherentes: elementos y auxiliares no casan.');
  }
  return items.map((item, position) => ({ item, aux: aux[position] as Aux }));
}

/** Grupo de la ruta: siempre existe cuando la expresión ha coincidido. */
function group(match: RegExpExecArray, position: number): string {
  return match[position] ?? '';
}

/** region_with_descendants del backend: la región y todas sus subregiones. */
function regionWithDescendants(tree: Catalogs['region_tree'], code: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const [region, parent] of tree) {
    children.set(parent, [...(children.get(parent) ?? []), region]);
  }
  const result = new Set<string>();
  const pending = [code];
  while (pending.length > 0) {
    const current = pending.pop() as string;
    result.add(current);
    pending.push(...(children.get(current) ?? []));
  }
  return result;
}

export function createStaticApi(source: DataSource) {
  const catalogs = () => source.load<Catalogs>('catalogos.json');

  async function index(): Promise<ExportIndex> {
    const data = await source.load<ExportIndex>('indice.json');
    if (data.format !== EXPORT_FORMAT) {
      throw new Error(`Formato de exportación ${data.format}: esta web lee el ${EXPORT_FORMAT}.`);
    }
    return data;
  }

  async function notFound(language: Language): Promise<Response> {
    return json((await catalogs()).errors[language].not_found, 404);
  }

  async function page(items: readonly unknown[], { url, language }: Context): Promise<Response> {
    const result = paginate(items, url);
    return result ? json(result) : json((await catalogs()).errors[language].invalid_page, 404);
  }

  async function structureFiles(id: string): Promise<StructureFiles | undefined> {
    const { shards } = await index();
    const files = await source.load<Record<string, StructureFiles>>(cardFile(id, shards));
    return files[id];
  }

  const structures: Handler = async (context) => {
    const { url } = context;
    const [data, { region_tree: tree }] = await Promise.all([
      source.load<Collection<StructureAux>>('estructuras.json'),
      catalogs(),
    ]);
    const types = multiple(url, 'type');
    const layer = single(url, 'layer');
    const system = single(url, 'system');
    const region = single(url, 'region');
    const regions = region ? regionWithDescendants(tree, region) : null;
    const parent = single(url, 'parent').toLowerCase();
    const code = single(url, 'code').toUpperCase();
    const terms = words(normalizeSearch(single(url, 'search')));

    const found: { item: Json; text: string; position: number }[] = [];
    rows(data).forEach(({ item, aux }, position) => {
      const [text, systems, regionCodes, type, itemLayer, itemCode, parents] = aux;
      const matches =
        (types.length === 0 || types.includes(type)) &&
        (!layer || itemLayer === layer) &&
        (!system || systems.includes(system)) &&
        (!regions || regionCodes.some((value) => regions.has(value))) &&
        (!parent || parents.includes(parent)) &&
        (!code || itemCode.toUpperCase() === code) &&
        terms.every(
          (term) =>
            text.includes(term) ||
            (Array.from(term).length >= FUZZY_MIN_LENGTH && wordSimilar(text, term)),
        );
      if (matches) {
        found.push({ item, text, position });
      }
    });
    if (terms.length === 0) {
      return page(
        found.map(({ item }) => item),
        context,
      );
    }
    // Primero lo más parecido; a igualdad, el orden por nombre (el de la exportación).
    const query = terms.join(' ');
    const ranked = found.map((entry) => ({
      ...entry,
      rank: wordSimilarity(query, entry.text),
      closeness: similarity(entry.text, query),
    }));
    ranked.sort((a, b) => b.rank - a.rank || b.closeness - a.closeness || a.position - b.position);
    return page(
      ranked.map(({ item }) => item),
      context,
    );
  };

  const terms: Handler = async (context) => {
    const { url } = context;
    const data = await source.load<Collection<TermAux>>('terminos.json');
    const letter = Array.from(single(url, 'letter'))[0]?.toLowerCase() ?? '';
    const language = single(url, 'language');
    const types = multiple(url, 'type');
    const search = words(glossaryKey(single(url, 'search')));
    const items = rows(data).filter(({ item, aux: [initial, normalized] }) => {
      return (
        (!letter || initial === letter) &&
        (!language || item.language === language) &&
        (types.length === 0 || types.includes(item.type as string)) &&
        search.every((term) => normalized.includes(term))
      );
    });
    return page(
      items.map(({ item }) => item),
      context,
    );
  };

  const termsIndex: Handler = async ({ url }) => {
    const index = (await catalogs()).terms_index;
    // Un idioma que no existe da el índice completo, como en el backend.
    const language = url.searchParams.get('language') ?? '';
    return json(index[language] ?? index['']);
  };

  const assets: Handler = async (context) => {
    const { url } = context;
    const [data, { region_tree: tree }] = await Promise.all([
      source.load<Collection<AssetAux>>('activos.json'),
      catalogs(),
    ]);
    const region = single(url, 'region');
    const regions = region ? regionWithDescendants(tree, region) : null;
    const layer = single(url, 'layer');
    const type = single(url, 'type');
    const structure = single(url, 'structure').toLowerCase();
    const items = rows(data).filter(({ aux: [assetType, assetRegion, assetLayer, mapped] }) => {
      return (
        (!regions || regions.has(assetRegion)) &&
        (!layer || assetLayer === layer) &&
        (!type || assetType === type) &&
        (!structure || mapped.includes(structure))
      );
    });
    return page(
      items.map(({ item }) => item),
      context,
    );
  };

  const manifest: Handler = async ({ match, language }) => {
    const id = group(match, 1);
    const data = await source.load<Collection<AssetAux>>('activos.json');
    const asset = rows(data).find(({ item }) => item.id === id);
    // Solo los modelos 3D tienen manifiesto.
    if (asset?.aux[0] !== 'MODEL_3D') {
      return notFound(language);
    }
    return json(await source.load<Json>(`manifiestos/${id}.json`));
  };

  const structurePart =
    (part: keyof StructureFiles): Handler =>
    async (context) => {
      const files = await structureFiles(group(context.match, 1));
      if (!files) {
        return notFound(context.language);
      }
      if (part !== 'relations') {
        return json(files[part]);
      }
      const { url } = context;
      const filters = (['type', 'category', 'direction'] as const)
        .map((key) => [key, url.searchParams.get(key)] as const)
        .filter(([, value]) => value);
      const relations = files.relations.filter((relation) =>
        filters.every(([key, value]) => relation[key] === value),
      );
      return page(relations, context);
    };

  const activities =
    (fixedKind: string | null): Handler =>
    async (context) => {
      const { url } = context;
      const [data, { region_tree: tree }] = await Promise.all([
        source.load<Activities>('actividades.json'),
        catalogs(),
      ]);
      const kinds = multiple(url, 'kind');
      const levels = multiple(url, 'level');
      const region = single(url, 'region');
      const regions = region ? regionWithDescendants(tree, region) : null;
      const structure = single(url, 'structure').toLowerCase();
      const search = words(normalizeSearch(single(url, 'search')));
      const items = rows<ActivityAux>(data).filter(({ aux }) => {
        const [kind, level, regionCode, structureIds, text] = aux;
        return (
          (!fixedKind || kind === fixedKind) &&
          (kinds.length === 0 || kinds.includes(kind)) &&
          (levels.length === 0 || levels.includes(level)) &&
          (!regions || regions.has(regionCode)) &&
          (!structure || structureIds.includes(structure)) &&
          search.every((term) => text.includes(term))
        );
      });
      return page(
        items.map(({ item }) => item),
        context,
      );
    };

  const activity: Handler = async ({ match, language }) => {
    const details = (await source.load<Activities>('actividades.json')).details;
    const detail = details[`${KINDS[group(match, 1)] ?? ''}/${group(match, 2)}`];
    return detail ? json(detail) : notFound(language);
  };

  const sources: Handler = async (context) => {
    const { url } = context;
    const data = await source.load<Sources>('fuentes.json');
    // Sin normalizar, como el backend: title o authors contienen cada palabra (icontains).
    const search = words(single(url, 'search')).map((term) => term.toUpperCase());
    const types = multiple(url, 'type');
    const items = rows<SourceAux>(data).filter(({ aux: [title, authors, type] }) => {
      return (
        (types.length === 0 || types.includes(type)) &&
        search.every(
          (term) => title.toUpperCase().includes(term) || authors.toUpperCase().includes(term),
        )
      );
    });
    return page(
      items.map(({ item }) => item),
      context,
    );
  };

  const sourceDetail: Handler = async ({ match, language }) => {
    const detail = (await source.load<Sources>('fuentes.json')).details[group(match, 1)];
    return detail ? json(detail) : notFound(language);
  };

  const catalog =
    (key: 'systems' | 'regions' | 'plans'): Handler =>
    async () =>
      json((await catalogs())[key]);

  const kinds = Object.keys(KINDS).join('|');
  const routes: ReadonlyArray<readonly [RegExp, Handler]> = [
    [/^anatomy\/systems\/$/, catalog('systems')],
    [/^anatomy\/regions\/$/, catalog('regions')],
    [/^anatomy\/structures\/$/, structures],
    [new RegExp(`^anatomy/structures/${UUID}/$`), structurePart('card')],
    [new RegExp(`^anatomy/structures/${UUID}/relations/$`), structurePart('relations')],
    [new RegExp(`^anatomy/structures/${UUID}/assets/$`), structurePart('assets')],
    [/^anatomy\/terms\/$/, terms],
    [/^anatomy\/terms\/index\/$/, termsIndex],
    [/^anatomy\/assets\/$/, assets],
    [new RegExp(`^anatomy/assets/${UUID}/manifest/$`), manifest],
    [/^learning\/items\/$/, activities(null)],
    ...Object.entries(KINDS).map(
      ([segment, kind]) => [new RegExp(`^learning/${segment}/$`), activities(kind)] as const,
    ),
    [new RegExp(`^learning/(${kinds})/${SLUG}/$`), activity],
    [/^references\/sources\/$/, sources],
    [new RegExp(`^references/sources/${UUID}/$`), sourceDetail],
    [/^billing\/plans\/$/, catalog('plans')],
    [/^assessments\/$/, async (context) => page((await catalogs()).assessments, context)],
  ];

  return {
    /** Respuesta a una petición de /api/v1 (las demás no deben llegar aquí). */
    async handle(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const language: Language = (request.headers.get('Accept-Language') ?? '')
        .toLowerCase()
        .startsWith('en')
        ? 'en'
        : 'es';
      if (request.method === 'GET') {
        const path = url.pathname.slice(API_PREFIX.length);
        for (const [pattern, handler] of routes) {
          const match = pattern.exec(path);
          if (match) {
            return handler({ url, language, match });
          }
        }
      }
      return json({ code: NEEDS_SERVER_CODE, detail: NEEDS_SERVER[language] }, 503);
    },
  };
}
