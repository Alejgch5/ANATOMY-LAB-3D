import type { LoadingManager, WebGLRenderer } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

import type { GltfParser } from '../managers/ModelLoader';

export interface GltfParserOptions {
  /**
   * URL base de los decodificadores, servidos por la propia aplicación (sin CDN externa):
   * de ella cuelgan ``draco/`` (geometría) y ``basis/`` (texturas KTX2).
   */
  decoderPath: string;
  /**
   * Gestor de carga de Three.js. Con ``setURLModifier`` redirige las URL de los
   * decodificadores: la página del visor de la app móvil los lleva incrustados y no tiene
   * servidor del que descargarlos (ADR 0041).
   */
  manager?: LoadingManager;
}

export interface BrowserGltfParser extends GltfParser {
  /** Las texturas KTX2 se transcodifican al formato que admite la GPU de este renderer. */
  setRenderer(renderer: WebGLRenderer): void;
}

/**
 * ¿Puede esta página compilar WebAssembly? Una Content-Security-Policy sin 'wasm-unsafe-eval'
 * lo impide (p. ej., la web publicada dentro de otra página); entonces Draco usa su
 * decodificador en JavaScript, más lento pero con el mismo resultado.
 */
export function canCompileWasm(): boolean {
  try {
    // El módulo válido más pequeño: «\0asm» y la versión 1.
    new WebAssembly.Module(new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]));
    return true;
  } catch {
    return false;
  }
}

/** GLTFLoader con Draco (geometría), KTX2/Basis (texturas) y Meshopt. */
export function createGltfParser({ decoderPath, manager }: GltfParserOptions): BrowserGltfParser {
  const base = decoderPath.endsWith('/') ? decoderPath : `${decoderPath}/`;
  const loader = new GLTFLoader(manager);
  const draco = new DRACOLoader(manager).setDecoderPath(`${base}draco/`);
  if (!canCompileWasm()) {
    // Solo entonces: three.js marca setDecoderConfig como obsoleto (r187, se quita en r194) y
    // avisa en la consola cada vez. Si desaparece, el tipo lo dirá al actualizar three.
    draco.setDecoderConfig({ type: 'js' });
  }
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  let ktx2: KTX2Loader | null = null;
  let ktx2Renderer: WebGLRenderer | null = null;
  return {
    setRenderer: (renderer) => {
      if (renderer === ktx2Renderer) return;
      ktx2 ??= new KTX2Loader(manager).setTranscoderPath(`${base}basis/`);
      ktx2.detectSupport(renderer);
      loader.setKTX2Loader(ktx2);
      ktx2Renderer = renderer;
    },
    parse: async (data, resourcePath) => (await loader.parseAsync(data, resourcePath)).scene,
    dispose: () => {
      draco.dispose();
      ktx2?.dispose();
    },
  };
}
