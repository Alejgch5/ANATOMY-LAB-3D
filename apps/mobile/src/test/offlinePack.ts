/** Escribe en el sistema de archivos simulado un paquete descargado (contenido FICTICIO). */
import type { OfflinePackContent, StructureCard, StructureRelation } from '@anatomy-lab/api-client';

import { type PackRecord, readIndex, writeIndex, writeJson } from '../offline/storage';

export function installPack(
  assetId: string,
  cards: StructureCard[],
  relations: Record<string, StructureRelation[]> = {},
  overrides: Partial<OfflinePackContent> = {},
): PackRecord {
  const contentPath = `packs/${assetId}/content-v1.json`;
  const content = {
    format_version: 1,
    asset_id: assetId,
    manifest: { manifest_version: 1, asset: { id: assetId }, nodes: [] },
    structures: cards,
    relations,
    systems: [
      {
        code: 'muscular',
        name: { es: 'Sistema muscular', en: 'Muscular system', la: '' },
        structure_count: 1,
      },
    ],
    regions: [
      {
        code: 'upper-limb',
        parent: null,
        name: { es: 'Miembro superior', en: 'Upper limb', la: '' },
      },
      { code: 'arm', parent: 'upper-limb', name: { es: 'Brazo', en: 'Arm', la: '' } },
    ],
    relationship_types: [],
    activities: [],
    ...overrides,
  } as unknown as OfflinePackContent;
  writeJson(contentPath, content);
  const record: PackRecord = {
    assetId,
    title: '[FICTICIO] Modelo descargado',
    assetVersion: '1.0.0',
    contentVersion: 'v1',
    lod: 'LOW',
    content: { path: contentPath, size: 100, sha256: null },
    model: { path: `models/${assetId}/1.0.0/low.glb`, size: 10, sha256: null },
    manifest: { path: `models/${assetId}/1.0.0/manifest.json`, size: 10, sha256: null },
    structures: cards.length,
    activities: 0,
    isFictitious: true,
    provenance: {
      code: 'PRV-FIC',
      license: 'CC BY 4.0',
      licenseUrl: null,
      attribution: 'Ficticio',
    },
    downloadedAt: '2026-12-21T10:00:00Z',
  };
  const index = readIndex();
  index.packs[assetId] = record;
  writeIndex(index);
  return record;
}
