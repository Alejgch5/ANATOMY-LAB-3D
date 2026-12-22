/** Paquete sin conexión FICTICIO para las pruebas (contenido y descriptor del servidor). */
import { ATLAS_IDS, makeCard } from '@anatomy-lab/anatomy-domain/testing';
import type { OfflinePack } from '@anatomy-lab/api-client';

import { ASSET_ID, GLB_LOW, GLB_MEDIUM, manifest } from './manifest';
import { fileSystemMock } from './mocks';

export const CONTENT_URL = `/api/v1/offline/packs/${ASSET_ID}/content/`;
export const LOW_URL = 'http://assets.test/dev-assets/ficticio/low.glb';

const sha = (text: string) => fileSystemMock().sha256(text);

/** Contenido de un paquete tal como lo sirve la API (JSON canónico). */
export function packContentText(title = 'Músculo de ejemplo'): string {
  const card = makeCard(ATLAS_IDS.muscle);
  return JSON.stringify({
    format_version: 1,
    asset_id: ASSET_ID,
    manifest: manifest({ LOW: sha(GLB_LOW), MEDIUM: sha(GLB_MEDIUM) }),
    structures: [{ ...card, names: { ...card.names, es: { ...card.names.es, preferred: title } } }],
    relations: {},
    systems: [],
    regions: [],
    relationship_types: [],
    activities: [],
  });
}

export function makePack(text: string, overrides: Partial<OfflinePack> = {}): OfflinePack {
  return {
    id: ASSET_ID,
    title: '[FICTICIO] Modelo de ejemplo',
    asset_version: '1.0.0',
    region: 'upper-limb',
    is_fictitious: true,
    content_version: sha(text),
    content_bytes: text.length,
    structures: 1,
    activities: 0,
    format_version: 1,
    files: manifest({ LOW: sha(GLB_LOW), MEDIUM: sha(GLB_MEDIUM) }).asset.files,
    provenance: {
      code: 'PRV-FIC',
      license: 'CC BY 4.0',
      license_url: null,
      attribution: '[FICTICIO] Autoría de ejemplo',
    },
    ...overrides,
  };
}

/** Respuesta con el texto exacto (para comprobar su SHA-256). */
export const serveText = (text: string) => () =>
  new Response(text, { headers: { 'Content-Type': 'application/json' } });
