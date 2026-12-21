/**
 * Protocolo entre la app móvil (React Native) y la página del visor que se carga en una
 * WebView (ADR 0041). La app envía **comandos** y la página responde con **eventos**; los dos
 * viajan como JSON con un sobre que identifica el origen y la versión del protocolo.
 *
 * Este módulo no importa Three.js ni el núcleo del visor (solo sus tipos), así que la app
 * puede usarlo sin arrastrar el motor 3D a su paquete de JavaScript.
 */
import type {
  CameraView,
  IsolationMode,
  LayerKey,
  Laterality,
  QualityName,
  SceneState,
  ViewerStatus,
} from '@anatomy-lab/viewer-core';

export const BRIDGE_SOURCE = 'anatomy-lab-viewer';
export const BRIDGE_VERSION = 1;
/** Máximo de identificadores por comando (igual que las escenas del núcleo). */
export const MAX_IDS = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIEWS: readonly CameraView[] = [
  'ANTERIOR',
  'POSTERIOR',
  'LEFT',
  'RIGHT',
  'SUPERIOR',
  'INFERIOR',
];
const STATUSES: readonly ViewerStatus[] = ['idle', 'loading', 'ready', 'error'];
const QUALITIES: readonly QualityName[] = ['LOW', 'MEDIUM', 'HIGH'];

// --- Comandos (app → visor) ------------------------------------------------------------------

export type BridgeCommand =
  /**
   * Carga el manifiesto local que la app escribió junto al GLB ya descargado. La URL es
   * relativa a la página (lo normal: la ruta absoluta del almacenamiento de la app puede
   * cambiar en iOS al actualizarla) o file://.
   */
  | { type: 'load'; manifestUrl: string }
  | { type: 'select'; id: string | null }
  | { type: 'setSelection'; ids: string[] }
  /**
   * Fija la selección (preguntas de identificación y spotter): mientras dure, tocar el modelo
   * no la cambia; la página sigue avisando de qué se tocó. ``null`` la libera.
   */
  | { type: 'lockSelection'; ids: string[] | null }
  | { type: 'frame'; ids: string[] }
  | { type: 'frameAll' }
  | { type: 'hide'; ids: string[] }
  | { type: 'show'; ids: string[] }
  | { type: 'showAll' }
  | { type: 'isolate'; ids: string[]; mode: IsolationMode }
  | { type: 'clearIsolation' }
  | { type: 'setLayerVisible'; layer: LayerKey; visible: boolean }
  | { type: 'setLayerOpacity'; layer: LayerKey; value: number }
  | { type: 'setView'; view: CameraView }
  | { type: 'applyScene'; scene: SceneState }
  | { type: 'resetAll' };

export type BridgeCommandType = BridgeCommand['type'];

// --- Eventos (visor → app) -------------------------------------------------------------------

export interface BridgeLayer {
  layer: LayerKey;
  visible: boolean;
  opacity: number;
  dissected: boolean;
  /** Estructuras del modelo en esta capa. */
  structures: number;
}

export interface BridgeState {
  status: ViewerStatus;
  /** Progreso de la carga (0 a 1). */
  progress: number;
  /** Código del último error de carga (LoadErrorCode del núcleo). */
  error: string | null;
  asset: { id: string; title: string; lod: string | null; fictitious: boolean } | null;
  structures: number;
  layers: BridgeLayer[];
  selection: string[];
  pickedSide: { structureId: string; laterality: 'LEFT' | 'RIGHT' } | null;
  hidden: number;
  isolated: number | null;
  locked: boolean;
  quality: QualityName;
}

export type BridgeEvent =
  | { type: 'ready'; webgl: boolean; webgl2: boolean; quality: QualityName }
  | { type: 'state'; state: BridgeState }
  /** Estructura tocada en el modelo (null: toque en el vacío). */
  | { type: 'pick'; structureId: string | null; laterality: Laterality | null; locked: boolean }
  | { type: 'loaded'; assetId: string; lod: string; durationMs: number }
  /** Escena aplicada; ``missing``: estructuras de la escena que no están en el modelo. */
  | { type: 'scene'; missing: string[] }
  | { type: 'error'; code: string; message: string };

export type BridgeEventType = BridgeEvent['type'];

interface Envelope<T> {
  source: typeof BRIDGE_SOURCE;
  version: typeof BRIDGE_VERSION;
  message: T;
}

// --- Validación ------------------------------------------------------------------------------

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIdList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_IDS &&
    value.every((id) => typeof id === 'string' && UUID.test(id))
  );
}

function isLayerKey(value: unknown): value is LayerKey {
  return typeof value === 'string' && /^[A-Z_]{1,32}$/.test(value);
}

function isUnit(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** ¿URL local? file:// o relativa a la página (sin esquema ni «//»): nunca de la red. */
export function isLocalUrl(value: unknown): boolean {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return false;
  if (/\s/.test(value) || value.startsWith('//')) return false;
  return value.startsWith('file://') || !SCHEME.test(value);
}

/** Comprueba un comando recibido; devuelve null si no lo es (se ignora). */
export function parseCommand(value: unknown): BridgeCommand | null {
  if (!isObject(value) || typeof value.type !== 'string') return null;
  const command = value as Json & { type: string };
  switch (command.type) {
    case 'load':
      return typeof command.manifestUrl === 'string' && isLocalUrl(command.manifestUrl)
        ? { type: 'load', manifestUrl: command.manifestUrl }
        : null;
    case 'select':
      return command.id === null || (typeof command.id === 'string' && UUID.test(command.id))
        ? { type: 'select', id: command.id }
        : null;
    case 'setSelection':
    case 'frame':
    case 'hide':
    case 'show':
      return isIdList(command.ids) ? { type: command.type, ids: command.ids } : null;
    case 'lockSelection':
      return command.ids === null || isIdList(command.ids)
        ? { type: 'lockSelection', ids: command.ids }
        : null;
    case 'isolate':
      return isIdList(command.ids) && (command.mode === 'hide' || command.mode === 'ghost')
        ? { type: 'isolate', ids: command.ids, mode: command.mode }
        : null;
    case 'setLayerVisible':
      return isLayerKey(command.layer) && typeof command.visible === 'boolean'
        ? { type: 'setLayerVisible', layer: command.layer, visible: command.visible }
        : null;
    case 'setLayerOpacity':
      return isLayerKey(command.layer) && isUnit(command.value)
        ? { type: 'setLayerOpacity', layer: command.layer, value: command.value }
        : null;
    case 'setView':
      return VIEWS.includes(command.view as CameraView)
        ? { type: 'setView', view: command.view as CameraView }
        : null;
    case 'applyScene':
      // La página la sanea con sanitizeScene del núcleo antes de aplicarla.
      return isObject(command.scene) ? { type: 'applyScene', scene: command.scene } : null;
    case 'frameAll':
    case 'showAll':
    case 'clearIsolation':
    case 'resetAll':
      return { type: command.type };
    default:
      return null;
  }
}

function isState(value: unknown): value is BridgeState {
  return (
    isObject(value) &&
    STATUSES.includes(value.status as ViewerStatus) &&
    typeof value.progress === 'number' &&
    Array.isArray(value.layers) &&
    Array.isArray(value.selection) &&
    QUALITIES.includes(value.quality as QualityName)
  );
}

/** Comprueba un evento recibido; devuelve null si no lo es (se ignora). */
export function parseEvent(value: unknown): BridgeEvent | null {
  if (!isObject(value) || typeof value.type !== 'string') return null;
  const event = value as Json & { type: string };
  switch (event.type) {
    case 'ready':
      return typeof event.webgl === 'boolean' &&
        typeof event.webgl2 === 'boolean' &&
        QUALITIES.includes(event.quality as QualityName)
        ? {
            type: 'ready',
            webgl: event.webgl,
            webgl2: event.webgl2,
            quality: event.quality as QualityName,
          }
        : null;
    case 'state':
      return isState(event.state) ? { type: 'state', state: event.state } : null;
    case 'pick':
      return (event.structureId === null || typeof event.structureId === 'string') &&
        typeof event.locked === 'boolean'
        ? {
            type: 'pick',
            structureId: event.structureId,
            laterality: (event.laterality as Laterality | null | undefined) ?? null,
            locked: event.locked,
          }
        : null;
    case 'loaded':
      return typeof event.assetId === 'string' &&
        typeof event.lod === 'string' &&
        typeof event.durationMs === 'number'
        ? {
            type: 'loaded',
            assetId: event.assetId,
            lod: event.lod,
            durationMs: event.durationMs,
          }
        : null;
    case 'scene':
      return isIdList(event.missing) ? { type: 'scene', missing: event.missing } : null;
    case 'error':
      return typeof event.code === 'string' && typeof event.message === 'string'
        ? { type: 'error', code: event.code, message: event.message }
        : null;
    default:
      return null;
  }
}

// --- Sobre -----------------------------------------------------------------------------------

function encode<T>(message: T): string {
  const envelope: Envelope<T> = { source: BRIDGE_SOURCE, version: BRIDGE_VERSION, message };
  return JSON.stringify(envelope);
}

function open(raw: unknown): unknown {
  if (typeof raw !== 'string') return null;
  let envelope: unknown;
  try {
    envelope = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !isObject(envelope) ||
    envelope.source !== BRIDGE_SOURCE ||
    envelope.version !== BRIDGE_VERSION
  ) {
    return null;
  }
  return envelope.message;
}

export const encodeCommand = (command: BridgeCommand): string => encode(command);
export const encodeEvent = (event: BridgeEvent): string => encode(event);
export const decodeCommand = (raw: unknown): BridgeCommand | null => parseCommand(open(raw));
export const decodeEvent = (raw: unknown): BridgeEvent | null => parseEvent(open(raw));

/**
 * JavaScript que la app inyecta en la WebView para entregar un comando. El JSON se pasa como
 * literal de texto (JSON.stringify), así que no puede romper el código que lo envuelve.
 */
export function commandScript(command: BridgeCommand): string {
  return `window.anatomyBridge&&window.anatomyBridge.receive(${JSON.stringify(encodeCommand(command))});true;`;
}

/**
 * JavaScript que la app inyecta antes de cargar la página con sus ajustes (calidad e idioma).
 * Una consulta (?quality=...) en una URL file:// no es fiable en todas las WebView.
 */
export function configScript(config: { quality: QualityName; locale: 'es' | 'en' }): string {
  return `window.anatomyBridgeConfig=${JSON.stringify(config)};true;`;
}
