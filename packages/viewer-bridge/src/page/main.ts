/**
 * Página del visor 3D de la app móvil (ADR 0041). Se carga en una WebView desde un archivo
 * local y monta el mismo núcleo que la web (viewer-core) sobre un lienzo a pantalla completa:
 * WebGL, decodificador Draco y Web Workers los pone el motor del sistema (Chromium en Android,
 * WebKit en iOS). La interfaz (fichas, capas, preguntas) es nativa y habla con esta página
 * mediante el protocolo de ../protocol.ts.
 */
import {
  AnatomyViewer,
  createCameraControls,
  createGltfParser,
  type Locale,
  type QualityName,
  QUALITY_PROFILES,
} from '@anatomy-lab/viewer-core';
import { PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

import { type BridgeEvent, decodeCommand, encodeEvent } from '../protocol';
import { BridgeController } from './controller';
import { createInlineDecoderManager, INLINE_DECODER_PATH } from './decoders';
import { createLocalFetch, readLocalJson } from './localFetch';

declare global {
  interface Window {
    /** Lo inyecta react-native-webview. */
    ReactNativeWebView?: { postMessage(message: string): void };
    /** Punto de entrada de los comandos de la app (ver commandScript en el protocolo). */
    anatomyBridge?: { receive(raw: string): void };
    /** Ajustes que la app inyecta antes de cargar la página (configScript). */
    anatomyBridgeConfig?: { quality?: string; locale?: string };
  }
}

const QUALITIES: readonly QualityName[] = ['LOW', 'MEDIUM', 'HIGH'];

function post(event: BridgeEvent): void {
  window.ReactNativeWebView?.postMessage(encodeEvent(event));
}

function webglSupport(): { webgl: boolean; webgl2: boolean } {
  try {
    const probe = document.createElement('canvas');
    const webgl2 = Boolean(probe.getContext('webgl2'));
    return { webgl2, webgl: webgl2 || Boolean(probe.getContext('webgl')) };
  } catch {
    return { webgl: false, webgl2: false };
  }
}

function start(): void {
  // La app inyecta los ajustes antes de cargar la página; las pruebas pueden usar la URL.
  const params = new URLSearchParams(window.location.search);
  const config = window.anatomyBridgeConfig ?? {};
  const requested = config.quality ?? params.get('quality');
  const quality = QUALITIES.find((name) => name === requested) ?? 'LOW';
  const locale: Locale = (config.locale ?? params.get('locale')) === 'en' ? 'en' : 'es';
  const support = webglSupport();
  if (!support.webgl) {
    post({ type: 'ready', ...support, quality });
    return;
  }

  const canvas = document.getElementById('viewer') as HTMLCanvasElement;
  const profile = QUALITY_PROFILES[quality];
  // El antialiasing se fija al crear el contexto: cambiar de calidad recarga la página.
  const renderer = new WebGLRenderer({
    canvas,
    antialias: profile.antialias,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.01, 100);
  camera.position.set(0, 0, 3);

  const parser = createGltfParser({
    decoderPath: INLINE_DECODER_PATH,
    manager: createInlineDecoderManager(),
  });
  const viewer = new AnatomyViewer({
    parser,
    quality,
    locale,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    fetch: createLocalFetch(),
  });
  viewer.setLabels('none');
  viewer.attach({
    renderer,
    scene,
    camera,
    domElement: canvas,
    createControls: createCameraControls,
    devicePixelRatio: window.devicePixelRatio,
  });

  // Pintado bajo demanda (ADR 0021): en reposo no se pinta, lo que ahorra batería.
  let frame = 0;
  let last = performance.now();
  const render = (time: number) => {
    frame = 0;
    const delta = Math.min(Math.max(time - last, 0) / 1000, 0.1);
    last = time;
    viewer.update(delta);
    renderer.render(scene, camera);
  };
  const invalidate = () => {
    if (frame === 0) frame = window.requestAnimationFrame(render);
  };
  viewer.events.on('invalidate', invalidate);

  const resize = () => {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    invalidate();
  };
  window.addEventListener('resize', resize);
  resize();

  canvas.addEventListener('webglcontextlost', () => {
    post({ type: 'error', code: 'context-lost', message: 'Se perdió el contexto WebGL.' });
  });

  const controller = new BridgeController({ viewer, readJson: readLocalJson, post });
  window.anatomyBridge = {
    receive(raw: string) {
      const command = decodeCommand(raw);
      if (!command) return;
      controller.handle(command).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        post({ type: 'error', code: 'command', message });
      });
    },
  };
  post({ type: 'ready', ...support, quality });
  controller.publishState();
}

start();
