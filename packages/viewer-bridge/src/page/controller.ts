import {
  type AnatomyViewer,
  type LayerKey,
  sanitizeScene,
  UNASSIGNED,
  type ViewerManifest,
  type ViewerState,
} from '@anatomy-lab/viewer-core';

import {
  type BridgeCommand,
  type BridgeEvent,
  type BridgeLayer,
  type BridgeState,
  MAX_IDS,
} from '../protocol';

/** Lo que el controlador usa del núcleo (en las pruebas, un doble). */
export type ControlledViewer = Pick<
  AnatomyViewer,
  | 'loadManifest'
  | 'select'
  | 'setSelection'
  | 'frameStructures'
  | 'frameAll'
  | 'hide'
  | 'show'
  | 'showAll'
  | 'isolate'
  | 'clearIsolation'
  | 'setLayerVisible'
  | 'setLayerOpacity'
  | 'setView'
  | 'applyScene'
  | 'resetAll'
  | 'events'
  | 'store'
>;

export interface ControllerOptions {
  viewer: ControlledViewer;
  /** Lee el manifiesto local (file://) que escribió la app. */
  readJson: (url: string) => Promise<unknown>;
  /** Envía un evento a la app (window.ReactNativeWebView.postMessage). */
  post: (event: BridgeEvent) => void;
  now?: () => number;
}

function isManifest(value: unknown): value is ViewerManifest {
  const manifest = value as Partial<ViewerManifest> | null;
  return (
    typeof manifest === 'object' &&
    manifest !== null &&
    typeof manifest.asset?.id === 'string' &&
    Array.isArray(manifest.asset.files) &&
    Array.isArray(manifest.nodes)
  );
}

/** Resumen del estado del núcleo que necesita la interfaz nativa (sin listas enormes). */
export function summarize(state: ViewerState, locked: boolean): BridgeState {
  const perLayer = new Map<LayerKey, number>();
  for (const entry of state.structures) {
    const key = entry.layer ?? UNASSIGNED;
    perLayer.set(key, (perLayer.get(key) ?? 0) + 1);
  }
  const layers: BridgeLayer[] = state.layers.map((layer) => ({
    ...layer,
    structures: perLayer.get(layer.layer) ?? 0,
  }));
  return {
    status: state.status,
    // Dos decimales: la barra de progreso no necesita más y así se envían menos mensajes.
    progress: Math.round(state.progress * 100) / 100,
    error: state.error,
    asset: state.asset
      ? {
          id: state.asset.id,
          title: state.asset.title,
          lod: state.asset.lod,
          fictitious: state.asset.fictitious,
        }
      : null,
    structures: state.structures.length,
    layers,
    selection: state.selection,
    pickedSide: state.pickedSide,
    hidden: state.hidden.length,
    isolated: state.isolated ? state.isolated.length : null,
    locked,
    quality: state.quality,
  };
}

/**
 * Traduce los comandos de la app a llamadas al núcleo y los cambios del núcleo a eventos.
 * Solo publica el estado cuando cambia, para no saturar el puente con mensajes repetidos.
 */
export class BridgeController {
  private locked: string[] | null = null;
  private lastState = '';
  private readonly offs: (() => void)[] = [];
  private readonly now: () => number;

  constructor(private readonly options: ControllerOptions) {
    this.now = options.now ?? (() => performance.now());
    const { viewer, post } = options;
    this.offs.push(
      viewer.events.on('pick', ({ structureId, laterality }) => {
        post({ type: 'pick', structureId, laterality, locked: this.locked !== null });
        // Selección fijada (preguntas): el toque no la cambia.
        if (this.locked) viewer.setSelection(this.locked);
      }),
      viewer.events.on('error', (error) => {
        post({ type: 'error', code: error.code, message: error.message });
      }),
      viewer.store.subscribe(() => this.publishState()),
    );
  }

  dispose(): void {
    for (const off of this.offs.splice(0)) off();
  }

  publishState(): void {
    const state = summarize(this.options.viewer.store.getSnapshot(), this.locked !== null);
    const serialized = JSON.stringify(state);
    if (serialized === this.lastState) return;
    this.lastState = serialized;
    this.options.post({ type: 'state', state });
  }

  async handle(command: BridgeCommand): Promise<void> {
    const { viewer } = this.options;
    switch (command.type) {
      case 'load':
        await this.load(command.manifestUrl);
        return;
      case 'select':
        if (!this.locked) viewer.select(command.id);
        return;
      case 'setSelection':
        if (!this.locked) viewer.setSelection(command.ids);
        return;
      case 'lockSelection':
        this.locked = command.ids;
        if (command.ids) viewer.setSelection(command.ids);
        this.publishState();
        return;
      case 'frame':
        await viewer.frameStructures(command.ids);
        return;
      case 'frameAll':
        await viewer.frameAll();
        return;
      case 'hide':
        viewer.hide(command.ids);
        return;
      case 'show':
        viewer.show(command.ids);
        return;
      case 'showAll':
        viewer.showAll();
        return;
      case 'isolate':
        viewer.isolate(command.ids, command.mode);
        return;
      case 'clearIsolation':
        viewer.clearIsolation();
        return;
      case 'setLayerVisible':
        viewer.setLayerVisible(command.layer, command.visible);
        return;
      case 'setLayerOpacity':
        viewer.setLayerOpacity(command.layer, command.value);
        return;
      case 'setView':
        await viewer.setView(command.view);
        return;
      case 'applyScene': {
        const scene = sanitizeScene(command.scene);
        if (!scene) return;
        const missing = await viewer.applyScene(scene);
        this.options.post({ type: 'scene', missing: missing.slice(0, MAX_IDS) });
        return;
      }
      case 'resetAll':
        this.locked = null;
        viewer.resetAll();
        this.publishState();
        return;
    }
  }

  private async load(manifestUrl: string): Promise<void> {
    const { viewer, readJson, post } = this.options;
    let manifest: unknown;
    try {
      manifest = await readJson(manifestUrl);
    } catch {
      post({ type: 'error', code: 'manifest', message: 'No se pudo leer el manifiesto local.' });
      return;
    }
    if (!isManifest(manifest)) {
      post({ type: 'error', code: 'manifest', message: 'El manifiesto local no es válido.' });
      return;
    }
    const start = this.now();
    await viewer.loadManifest(manifest);
    const state = viewer.store.getSnapshot();
    if (state.status === 'ready' && state.asset) {
      post({
        type: 'loaded',
        assetId: state.asset.id,
        lod: state.asset.lod ?? '',
        durationMs: Math.round(this.now() - start),
      });
    }
  }
}
