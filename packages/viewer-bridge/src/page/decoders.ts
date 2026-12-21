/**
 * Decodificador Draco incrustado en la página del visor.
 *
 * La página se carga desde un archivo local y no tiene servidor del que descargar los
 * decodificadores, así que viajan dentro del propio HTML: el envoltorio JavaScript como texto
 * y el binario WebAssembly como data URL (base64). Un ``LoadingManager`` de Three.js redirige
 * las URL que pide DRACOLoader a esas copias. KTX2/Basis no se incluye: ningún modelo actual
 * tiene texturas (ADR 0041).
 */
import { LoadingManager } from 'three';
import { wasmBase64, wrapperSource } from 'virtual:draco-decoder';

/** Ruta ficticia de los decodificadores: nunca se descarga, el gestor la sustituye. */
export const INLINE_DECODER_PATH = 'inline:/';

export function inlineDecoderUrls(): Record<string, string> {
  return {
    [`${INLINE_DECODER_PATH}draco/draco_wasm_wrapper.js`]: `data:text/javascript;charset=utf-8,${encodeURIComponent(wrapperSource)}`,
    [`${INLINE_DECODER_PATH}draco/draco_decoder.wasm`]: `data:application/wasm;base64,${wasmBase64}`,
  };
}

export function createInlineDecoderManager(): LoadingManager {
  const urls = inlineDecoderUrls();
  const manager = new LoadingManager();
  manager.setURLModifier((url) => urls[url] ?? url);
  return manager;
}
