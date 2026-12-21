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
