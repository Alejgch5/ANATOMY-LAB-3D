/** Las 13 capas del visor (sección 8.3 del documento maestro). */
export const LAYERS = [
  'SKIN',
  'SUBCUTANEOUS_TISSUE',
  'FASCIA',
  'MUSCLES',
  'TENDONS',
  'LIGAMENTS',
  'BONES',
  'JOINTS',
  'NERVES',
  'ARTERIES',
  'VEINS',
  'ORGANS',
  'LYMPHATIC',
] as const;

export type Layer = (typeof LAYERS)[number];

/** Nodos sin capa conocida (p. ej., geometría de contexto sin mapear). */
export const UNASSIGNED = 'UNASSIGNED';
export type LayerKey = Layer | typeof UNASSIGNED;

/**
 * Orden de disección por defecto, de superficial a profundo.
 * **Propuesta pendiente del revisor anatómico**: la profundidad real depende de la
 * región; cada activo podrá definir su propio orden.
 */
export const DEFAULT_DISSECTION_ORDER: readonly Layer[] = [
  'SKIN',
  'SUBCUTANEOUS_TISSUE',
  'FASCIA',
  'MUSCLES',
  'TENDONS',
  'LYMPHATIC',
  'VEINS',
  'ARTERIES',
  'NERVES',
  'LIGAMENTS',
  'JOINTS',
  'BONES',
  'ORGANS',
];

export function isLayer(value: unknown): value is Layer {
  return typeof value === 'string' && (LAYERS as readonly string[]).includes(value);
}
