/**
 * Lectura del contenido descargado (paquetes sin conexión, ADR 0043). Se carga del disco
 * cuando hace falta y se guarda en memoria por versión.
 */
import type {
  AnatomicalRegion,
  AnatomicalSystem,
  LearningItemDetail,
  OfflinePackContent,
  StructureCard,
  StructureRelation,
} from '@anatomy-lab/api-client';

import { fileAt, type PackRecord, readIndex } from './storage';

const loaded = new Map<string, OfflinePackContent>();

export function downloadedPacks(): PackRecord[] {
  return Object.values(readIndex().packs).sort((a, b) => a.title.localeCompare(b.title));
}

export async function packContent(record: PackRecord): Promise<OfflinePackContent | null> {
  const key = `${record.assetId}:${record.contentVersion}`;
  const cached = loaded.get(key);
  if (cached) return cached;
  const file = fileAt(record.content.path);
  if (!file.exists) return null;
  const content = JSON.parse(await file.text()) as OfflinePackContent;
  loaded.set(key, content);
  return content;
}

/** Olvida el contenido en memoria (tras borrar o actualizar un paquete). */
export function forgetLoadedContent(): void {
  loaded.clear();
}

async function allContents(): Promise<OfflinePackContent[]> {
  const contents = await Promise.all(downloadedPacks().map(packContent));
  return contents.filter((content): content is OfflinePackContent => content !== null);
}

export async function offlineCard(id: string): Promise<StructureCard | null> {
  for (const content of await allContents()) {
    const card = content.structures.find((item) => item.id === id);
    if (card) return card;
  }
  return null;
}

export async function offlineRelations(id: string): Promise<StructureRelation[] | null> {
  for (const content of await allContents()) {
    const relations = content.relations[id];
    if (relations) return relations;
  }
  return null;
}

/** Todas las fichas descargadas, sin repetir (una estructura puede estar en varios modelos). */
export async function offlineCards(): Promise<StructureCard[]> {
  const cards = new Map<string, StructureCard>();
  for (const content of await allContents()) {
    for (const card of content.structures) if (!cards.has(card.id)) cards.set(card.id, card);
  }
  return [...cards.values()];
}

export async function offlineCatalogs(): Promise<{
  systems: AnatomicalSystem[];
  regions: AnatomicalRegion[];
} | null> {
  const [first] = await allContents();
  return first ? { systems: first.systems, regions: first.regions } : null;
}

export async function offlineActivities(): Promise<LearningItemDetail[]> {
  const activities = new Map<string, LearningItemDetail>();
  for (const content of await allContents()) {
    for (const item of content.activities) activities.set(`${item.kind}:${item.slug}`, item);
  }
  return [...activities.values()];
}

/** Modelos descargados que contienen la estructura. */
export async function packsWithStructure(id: string): Promise<PackRecord[]> {
  const records: PackRecord[] = [];
  for (const record of downloadedPacks()) {
    const content = await packContent(record);
    if (content?.structures.some((card) => card.id === id)) records.push(record);
  }
  return records;
}
