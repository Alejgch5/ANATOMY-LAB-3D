import type { CameraView, IsolationMode, LabelsMode } from './types';

/**
 * Escena de un paso de una actividad guiada (lección, recorrido o disección; ADR 0030).
 * Describe el estado completo que debe mostrar el visor: lo que no aparece vuelve al estado
 * inicial del modelo. Las estructuras se identifican por su UUID.
 */
export interface SceneState {
  /** Vista de la cámara; con ``focus``, orienta la cámara y encuadra esas estructuras. */
  view?: CameraView;
  /** Estructuras que encuadra la cámara (también si están ocultas). */
  focus?: string[];
  /** Selección: resaltada y con su ficha. */
  select?: string[];
  /** Estructuras ocultas (retiradas, en una disección). */
  hide?: string[];
  isolate?: { ids: string[]; mode: IsolationMode };
  /** Capas retiradas por el control de disección (0 = ninguna). */
  dissectionLevel?: number;
  labels?: LabelsMode;
}

const VIEWS: readonly CameraView[] = [
  'ANTERIOR',
  'POSTERIOR',
  'LEFT',
  'RIGHT',
  'SUPERIOR',
  'INFERIOR',
];
const LABELS: readonly LabelsMode[] = ['none', 'selection', 'all'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS = 100;
const MAX_DISSECTION_LEVEL = 20;

function ids(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const valid = value.filter((item): item is string => typeof item === 'string' && UUID.test(item));
  return [...new Set(valid.map((item) => item.toLowerCase()))].slice(0, MAX_IDS);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Sanea una escena recibida de la API (JSON no confiable): ignora claves desconocidas y
 * valores inválidos, y acepta ``dissection_level`` o ``dissectionLevel``. Devuelve null si
 * no hay escena.
 */
export function sanitizeScene(input: unknown): SceneState | null {
  if (!isRecord(input)) return null;
  const scene: SceneState = {};
  if (typeof input.view === 'string' && (VIEWS as readonly string[]).includes(input.view)) {
    scene.view = input.view as CameraView;
  }
  for (const key of ['focus', 'select', 'hide'] as const) {
    const values = ids(input[key]);
    if (values.length > 0) scene[key] = values;
  }
  if (isRecord(input.isolate)) {
    const values = ids(input.isolate.ids);
    const mode = input.isolate.mode === 'ghost' ? 'ghost' : 'hide';
    if (values.length > 0) scene.isolate = { ids: values, mode };
  }
  const level = input.dissectionLevel ?? input.dissection_level;
  if (Number.isInteger(level) && (level as number) >= 0) {
    scene.dissectionLevel = Math.min(level as number, MAX_DISSECTION_LEVEL);
  }
  if (typeof input.labels === 'string' && (LABELS as readonly string[]).includes(input.labels)) {
    scene.labels = input.labels as LabelsMode;
  }
  return scene;
}

/** Identificadores que menciona una escena, sin repetir. */
export function sceneStructureIds(scene: SceneState): string[] {
  return [
    ...new Set([
      ...(scene.focus ?? []),
      ...(scene.select ?? []),
      ...(scene.hide ?? []),
      ...(scene.isolate?.ids ?? []),
    ]),
  ];
}
