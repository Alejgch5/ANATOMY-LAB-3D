import type { StructureCitation } from '@anatomy-lab/api-client';

/** Enlace verificable de una fuente: DOI, PubMed o URL (en ese orden). */
export function sourceHref(source: StructureCitation['source']): string | null {
  if (source.doi) return `https://doi.org/${source.doi}`;
  if (source.pmid) return `https://pubmed.ncbi.nlm.nih.gov/${source.pmid}/`;
  return source.url || null;
}

/** Fuentes citadas por la ficha, sin repetir (una fuente puede citarse varias veces). */
export function uniqueSources(citations: readonly StructureCitation[]) {
  const seen = new Map<string, { source: StructureCitation['source']; locators: string[] }>();
  for (const citation of citations) {
    const entry = seen.get(citation.source.id) ?? { source: citation.source, locators: [] };
    if (citation.locator && !entry.locators.includes(citation.locator)) {
      entry.locators.push(citation.locator);
    }
    seen.set(citation.source.id, entry);
  }
  return [...seen.values()];
}
