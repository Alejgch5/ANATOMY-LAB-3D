/** Decodificador Draco que vite.config.ts incrusta en la página (módulo virtual). */
declare module 'virtual:draco-decoder' {
  /** draco_decoder.wasm de Three.js, en base64. */
  export const wasmBase64: string;
  /** draco_wasm_wrapper.js de Three.js. */
  export const wrapperSource: string;
}
