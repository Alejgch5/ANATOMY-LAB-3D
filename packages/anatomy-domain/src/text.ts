/** Textos del contenido publicado y grupos de valores de catálogo que traduce cada interfaz. */

export interface LocalizedText {
  es: string;
  en: string;
}

export type ChoiceGroup =
  | 'fiberTypes'
  | 'boneShapes'
  | 'jointClasses'
  | 'synovialSubtypes'
  | 'ligamentTypes'
  | 'landmarkTypes'
  | 'modalities'
  | 'externalIds'
  | 'hierarchy';

/** Párrafos de un texto sin formato: una línea en blanco los separa (ADR 0029). */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}
