import { describe, expect, it } from 'vitest';

import { createStaticApi } from './api';
import { cardFile, type DataSource } from './data';

// Datos FICTICIOS con la forma de una exportación (manage.py export_static_edition).
const FEMUR = '10000000-0000-4000-8000-000000000001';
const TIBIA = '20000000-0000-4000-8000-000000000002';
const BICEPS = '30000000-0000-4000-8000-000000000003';
const HUMERUS = '40000000-0000-4000-8000-000000000004';
const MODEL = '50000000-0000-4000-8000-000000000005';
const IMAGE = '60000000-0000-4000-8000-000000000006';
const SOURCE = '70000000-0000-4000-8000-000000000007';
const SHARDS = 4;

const structure = (id: string, name: string) => ({ id, name: { es: name } });

function files(): Record<string, unknown> {
  const cards: Record<string, Record<string, unknown>> = {};
  for (const [id, name] of [
    [FEMUR, 'Fémur'],
    [TIBIA, 'Tibia'],
    [BICEPS, 'Bíceps braquial'],
    [HUMERUS, 'Húmero'],
  ] as const) {
    const shard = (cards[cardFile(id, SHARDS)] ??= {});
    shard[id] = {
      card: { id, names: { es: name } },
      relations: Array.from({ length: id === FEMUR ? 3 : 0 }, (_, i) => ({
        id: `r${i}`,
        type: i === 0 ? 'ARTICULATES_WITH' : 'SUPPLIED_BY',
        category: 'STRUCTURAL',
        direction: 'OUTGOING',
      })),
      assets: [{ asset: { id: MODEL }, nodes: [] }],
    };
  }
  // La exportación escribe todos los grupos de fichas, también los vacíos.
  for (let shard = 0; shard < SHARDS; shard += 1) {
    cards[`fichas/${String(shard).padStart(3, '0')}.json`] ??= {};
  }
  return {
    'indice.json': { format: 1, exported_on: '2026-12-24', shards: SHARDS, counts: {} },
    'catalogos.json': {
      systems: [{ code: 'SKELETAL' }],
      regions: [{ code: 'LOWER_LIMB' }],
      region_tree: [
        ['LOWER_LIMB', ''],
        ['THIGH', 'LOWER_LIMB'],
        ['LEG', 'LOWER_LIMB'],
        ['UPPER_LIMB', ''],
      ],
      terms_index: { '': [{ letter: 'f', count: 2 }], es: [{ letter: 'f', count: 1 }], en: [] },
      plans: { plans: [{ code: 'FREE' }] },
      assessments: Array.from({ length: 25 }, (_, i) => ({ slug: `evaluacion-${i}` })),
      errors: {
        es: {
          not_found: { code: 'not_found', detail: 'No encontrado.' },
          invalid_page: { code: 'not_found', detail: 'Página inválida.' },
        },
        en: {
          not_found: { code: 'not_found', detail: 'Not found.' },
          invalid_page: { code: 'not_found', detail: 'Invalid page.' },
        },
      },
    },
    // En el orden de la API (por nombre); los auxiliares van alineados.
    'estructuras.json': {
      fields: [],
      items: [
        structure(BICEPS, 'Bíceps braquial'),
        structure(FEMUR, 'Fémur'),
        structure(HUMERUS, 'Húmero'),
        structure(TIBIA, 'Tibia'),
      ],
      aux: [
        [
          'biceps braquial biceps brachii',
          ['MUSCULAR'],
          ['UPPER_LIMB'],
          'MUSCLE',
          'MUSCLES',
          'AL-3',
          [HUMERUS],
        ],
        ['femur thigh bone os femoris', ['SKELETAL'], ['THIGH'], 'BONE', 'BONES', 'AL-1', []],
        ['humero humerus', ['SKELETAL'], ['UPPER_LIMB'], 'BONE', 'BONES', 'AL-4', []],
        ['tibia shin bone', ['SKELETAL'], ['LEG'], 'BONE', 'BONES', 'AL-2', []],
      ],
    },
    ...cards,
    'terminos.json': {
      fields: [],
      items: [
        { text: '[FICTICIO] Fémur de ejemplo', language: 'es', type: 'PREFERRED' },
        { text: 'Femur', language: 'en', type: 'PREFERRED' },
        { text: 'Tibia', language: 'la', type: 'SYNONYM' },
      ],
      aux: [
        ['f', 'femur de ejemplo'],
        ['f', 'femur'],
        ['t', 'tibia'],
      ],
    },
    'activos.json': {
      fields: [],
      items: [{ id: IMAGE }, { id: MODEL }],
      aux: [
        ['IMAGE', 'UPPER_LIMB', '', [BICEPS]],
        ['MODEL_3D', 'LOWER_LIMB', 'BONES', [FEMUR, TIBIA]],
      ],
    },
    [`manifiestos/${MODEL}.json`]: { asset: { id: MODEL }, nodes: [] },
    'actividades.json': {
      fields: [],
      items: [{ slug: 'leccion-femur' }, { slug: 'recorrido-pierna' }],
      aux: [
        ['LESSON', 'BASIC', 'THIGH', [FEMUR], 'leccion del femur'],
        ['TOUR', 'ADVANCED', 'LEG', [TIBIA], 'recorrido por la pierna'],
      ],
      details: { 'LESSON/leccion-femur': { slug: 'leccion-femur', steps: [] } },
    },
    'fuentes.json': {
      fields: [],
      items: [{ id: SOURCE }],
      aux: [['Gray’s Anatomy', 'Standring S', 'BOOK']],
      details: { [SOURCE]: { id: SOURCE, cited_by: {} } },
    },
  };
}

function api(data = files()) {
  const source: DataSource = {
    load: <T>(path: string) =>
      path in data
        ? Promise.resolve(data[path] as T)
        : Promise.reject(new Error(`No existe ${path}`)),
  };
  return createStaticApi(source);
}

async function get(path: string, language = 'es', data = files()) {
  const response = await api(data).handle(
    new Request(`http://edicion.local/api/v1/${path}`, {
      headers: { 'Accept-Language': language },
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

const ids = (body: Record<string, unknown>) =>
  (body.results as { id: string }[]).map((item) => item.id);

describe('API de la edición estática', () => {
  it('pagina como el backend: 20 por defecto, enlaces con los parámetros ordenados', async () => {
    const { body } = await get('assessments/');
    expect(body.count).toBe(25);
    expect(body.results).toHaveLength(20);
    expect(body.previous).toBeNull();
    expect(body.next).toBe('http://edicion.local/api/v1/assessments/?page=2');

    const second = (await get('assessments/?page=2&a=1')).body;
    expect(second.results).toHaveLength(5);
    expect(second.next).toBeNull();
    expect(second.previous).toBe('http://edicion.local/api/v1/assessments/?a=1');
  });

  it('una página fuera de rango es un 404 «Página inválida», en el idioma pedido', async () => {
    expect(await get('assessments/?page=9')).toEqual({
      status: 404,
      body: { code: 'not_found', detail: 'Página inválida.' },
    });
    expect((await get('assessments/?page=0', 'en')).body.detail).toBe('Invalid page.');
  });

  it('estructuras en el orden de la API y con los filtros del backend', async () => {
    expect(ids((await get('anatomy/structures/')).body)).toEqual([BICEPS, FEMUR, HUMERUS, TIBIA]);
    expect(
      ids((await get('anatomy/structures/?type=MUSCLE&type=BONE&system=SKELETAL')).body),
    ).toEqual([FEMUR, HUMERUS, TIBIA]);
    // La región incluye sus subregiones.
    expect(ids((await get('anatomy/structures/?region=LOWER_LIMB')).body)).toEqual([FEMUR, TIBIA]);
    expect(ids((await get(`anatomy/structures/?parent=${HUMERUS.toUpperCase()}`)).body)).toEqual([
      BICEPS,
    ]);
    expect(ids((await get('anatomy/structures/?code=al-2')).body)).toEqual([TIBIA]);
    expect(ids((await get('anatomy/structures/?layer=MUSCLES')).body)).toEqual([BICEPS]);
  });

  it('busca como PostgreSQL: sin tildes, con erratas desde 4 letras y por parecido', async () => {
    expect(ids((await get('anatomy/structures/?search=FÉMUR')).body)).toEqual([FEMUR]);
    expect(ids((await get('anatomy/structures/?search=femr')).body)).toEqual([FEMUR]);
    // Con menos de 4 letras no hay erratas: «fmr» no es un texto de ninguna estructura.
    expect((await get('anatomy/structures/?search=fmr')).body.count).toBe(0);
    // «bone» está en tres: primero la que más se parece en conjunto (empate de palabra).
    expect(ids((await get('anatomy/structures/?search=bone')).body)).toEqual([TIBIA, FEMUR]);
  });

  it('ficha, relaciones (filtrables y paginadas) y activos de una estructura', async () => {
    expect((await get(`anatomy/structures/${FEMUR}/`)).body).toEqual({
      id: FEMUR,
      names: { es: 'Fémur' },
    });
    const relations = (await get(`anatomy/structures/${FEMUR}/relations/?type=SUPPLIED_BY`)).body;
    expect(relations.count).toBe(2);
    expect((await get(`anatomy/structures/${TIBIA}/assets/`)).body).toEqual([
      { asset: { id: MODEL }, nodes: [] },
    ]);
  });

  it('una estructura que no existe es un 404 «No encontrado»', async () => {
    const missing = '99999999-0000-4000-8000-000000000000';
    expect(await get(`anatomy/structures/${missing}/`)).toEqual({
      status: 404,
      body: { code: 'not_found', detail: 'No encontrado.' },
    });
    expect((await get(`anatomy/structures/${missing}/relations/`, 'en')).body.detail).toBe(
      'Not found.',
    );
  });

  it('glosario: letra, idioma, tipo y búsqueda sin la etiqueta inicial', async () => {
    const texts = async (query: string) =>
      ((await get(`anatomy/terms/?${query}`)).body.results as { text: string }[]).map(
        (term) => term.text,
      );
    expect(await texts('letter=F')).toEqual(['[FICTICIO] Fémur de ejemplo', 'Femur']);
    expect(await texts('language=en')).toEqual(['Femur']);
    expect(await texts('type=SYNONYM')).toEqual(['Tibia']);
    expect(await texts('search=Fémur ejemplo')).toEqual(['[FICTICIO] Fémur de ejemplo']);
    expect(await texts('search=[FICTICIO]')).toEqual([
      '[FICTICIO] Fémur de ejemplo',
      'Femur',
      'Tibia',
    ]);
  });

  it('índice del glosario: un idioma desconocido da el índice completo', async () => {
    expect((await get('anatomy/terms/index/?language=es')).body).toEqual([
      { letter: 'f', count: 1 },
    ]);
    expect((await get('anatomy/terms/index/?language=xx')).body).toEqual([
      { letter: 'f', count: 2 },
    ]);
  });

  it('activos y manifiestos: solo los modelos 3D tienen manifiesto', async () => {
    expect(ids((await get('anatomy/assets/?type=MODEL_3D')).body)).toEqual([MODEL]);
    expect(ids((await get(`anatomy/assets/?type=IMAGE&structure=${BICEPS}`)).body)).toEqual([
      IMAGE,
    ]);
    expect(ids((await get('anatomy/assets/?region=LOWER_LIMB')).body)).toEqual([MODEL]);
    expect((await get(`anatomy/assets/${MODEL}/manifest/`)).status).toBe(200);
    expect((await get(`anatomy/assets/${IMAGE}/manifest/`)).status).toBe(404);
  });

  it('actividades: filtros, la lista de un tipo y la actividad', async () => {
    const slugs = async (path: string) =>
      ((await get(path)).body.results as { slug: string }[]).map((item) => item.slug);
    expect(await slugs('learning/items/?kind=TOUR')).toEqual(['recorrido-pierna']);
    expect(await slugs('learning/items/?region=LOWER_LIMB&level=BASIC')).toEqual(['leccion-femur']);
    expect(await slugs(`learning/items/?structure=${TIBIA}`)).toEqual(['recorrido-pierna']);
    expect(await slugs('learning/items/?search=Pierna')).toEqual(['recorrido-pierna']);
    expect(await slugs('learning/lessons/')).toEqual(['leccion-femur']);
    expect((await get('learning/lessons/leccion-femur/')).body.slug).toBe('leccion-femur');
    expect((await get('learning/tours/leccion-femur/')).status).toBe(404);
  });

  it('bibliografía: cada palabra en el título o en los autores, sin distinguir mayúsculas', async () => {
    expect((await get('references/sources/?search=standring gray')).body.count).toBe(1);
    expect((await get('references/sources/?search=netter')).body.count).toBe(0);
    expect((await get(`references/sources/${SOURCE}/`)).body.id).toBe(SOURCE);
  });

  it('lo que necesita el servidor contesta 503 con un aviso, también las escrituras', async () => {
    expect(await get('users/me/')).toEqual({
      status: 503,
      body: {
        code: 'static_edition',
        detail:
          'La edición estática no tiene servidor: esta función necesita la plataforma completa.',
      },
    });
    const login = await api().handle(
      new Request('http://edicion.local/api/v1/auth/login/', {
        method: 'POST',
        body: '{}',
        headers: { 'Accept-Language': 'en' },
      }),
    );
    expect(login.status).toBe(503);
    expect(((await login.json()) as { detail: string }).detail).toMatch(/static edition/);
  });

  it('rechaza una exportación de otro formato', async () => {
    const data = files();
    data['indice.json'] = { format: 99, shards: SHARDS };
    await expect(get(`anatomy/structures/${FEMUR}/`, 'es', data)).rejects.toThrow(/Formato/);
  });
});
