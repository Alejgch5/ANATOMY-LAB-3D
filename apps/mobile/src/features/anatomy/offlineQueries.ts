/**
 * Consultas del atlas sobre las fichas descargadas (sin conexión): filtros por sistema y región
 * (con sus subregiones) y búsqueda por nombre en español, inglés o latín, sinónimos incluidos.
 */
import type { AnatomicalRegion, StructureCard, StructureSummary } from '@anatomy-lab/api-client';

export interface StructureFilters {
  system?: string;
  region?: string;
  search?: string;
}

/** Minúsculas y sin tildes, para comparar como el buscador de la web. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function descendants(regions: readonly AnatomicalRegion[], code: string): Set<string> {
  const result = new Set([code]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const region of regions) {
      if (region.parent && result.has(region.parent) && !result.has(region.code)) {
        result.add(region.code);
        grew = true;
      }
    }
  }
  return result;
}

export function summaryOf(card: StructureCard): StructureSummary {
  return {
    id: card.id,
    code: card.code,
    type: card.type,
    layer: card.layer,
    precision_level: card.precision_level,
    name: {
      es: card.names.es.preferred,
      en: card.names.en.preferred,
      la: card.names.la.preferred,
    },
    systems: card.systems.map((item) => item.code),
    regions: card.regions.map((item) => item.code),
    version: card.version,
    is_fictitious: card.is_fictitious,
  };
}

function namesOf(card: StructureCard): string[] {
  return (['es', 'en', 'la'] as const).flatMap((language) => {
    const names = card.names[language];
    return [names.preferred, ...names.synonyms, ...names.eponyms, ...names.abbreviations];
  });
}

/** 0: nombre exacto; 1: empieza por el texto; 2: contiene el texto; null: no coincide. */
function rank(card: StructureCard, query: string): number | null {
  let best: number | null = null;
  for (const name of namesOf(card).map(normalizeText)) {
    const score = name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : null;
    if (score !== null && (best === null || score < best)) best = score;
  }
  return best;
}

export function filterCards(
  cards: readonly StructureCard[],
  filters: StructureFilters,
  regions: readonly AnatomicalRegion[],
): StructureSummary[] {
  const query = filters.search ? normalizeText(filters.search) : '';
  const regionCodes = filters.region ? descendants(regions, filters.region) : null;
  const matches: { card: StructureCard; score: number }[] = [];
  for (const card of cards) {
    if (filters.system && !card.systems.some((item) => item.code === filters.system)) continue;
    if (regionCodes && !card.regions.some((item) => regionCodes.has(item.code))) continue;
    const score = query ? rank(card, query) : 0;
    if (score === null) continue;
    matches.push({ card, score });
  }
  matches.sort(
    (a, b) =>
      a.score - b.score || a.card.names.es.preferred.localeCompare(b.card.names.es.preferred),
  );
  return matches.map((match) => summaryOf(match.card));
}
