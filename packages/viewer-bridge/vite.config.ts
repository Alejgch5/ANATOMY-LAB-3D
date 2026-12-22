import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

import { defineConfig, type Plugin } from 'vite';

const require = createRequire(import.meta.url);
const DRACO_MODULE = 'virtual:draco-decoder';

/**
 * Módulo virtual con el decodificador Draco de Three.js (el mismo que sirve la web): el
 * envoltorio JavaScript como texto y el binario WebAssembly en base64 (ver src/page/decoders.ts).
 */
function dracoDecoder(): Plugin {
  const resolved = `\0${DRACO_MODULE}`;
  return {
    name: 'anatomy-lab:draco-decoder',
    resolveId: (source) => (source === DRACO_MODULE ? resolved : null),
    load(id) {
      if (id !== resolved) return null;
      const dir = dirname(require.resolve('three/examples/jsm/libs/draco/gltf/draco_decoder.wasm'));
      const wasm = readFileSync(join(dir, 'draco_decoder.wasm')).toString('base64');
      const wrapper = readFileSync(join(dir, 'draco_wasm_wrapper.js'), 'utf8');
      return [
        `export const wasmBase64 = ${JSON.stringify(wasm)};`,
        `export const wrapperSource = ${JSON.stringify(wrapper)};`,
      ].join('\n');
    },
  };
}

/**
 * La WebView carga un único archivo local: el JavaScript (núcleo del visor, Three.js y el
 * decodificador Draco incrustado) se mete dentro del HTML y no se emite nada más.
 */
function singleFile(): Plugin {
  return {
    name: 'anatomy-lab:viewer-single-file',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const html = Object.values(bundle).find(
        (file) => file.type === 'asset' && file.fileName.endsWith('.html'),
      );
      if (!html || html.type !== 'asset') throw new Error('No se generó viewer.html.');
      let source = String(html.source);
      for (const [fileName, file] of Object.entries(bundle)) {
        if (file.type === 'chunk') {
          const tag = new RegExp(
            `<script type="module"[^>]*src="[^"]*${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*></script>`,
          );
          if (!tag.test(source)) throw new Error(`No se encontró la etiqueta de ${fileName}.`);
          // «</script» o «<!--» dentro del código cerrarían la etiqueta antes de tiempo.
          const code = file.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
          source = source.replace(tag, () => `<script type="module">${code}</script>`);
        }
        if (file !== html) delete bundle[fileName];
      }
      html.source = source;
    },
  };
}

export default defineConfig({
  root: resolve(import.meta.dirname, 'src/page'),
  base: './',
  plugins: [dracoDecoder(), singleFile()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: false,
    cssCodeSplit: false,
    reportCompressedSize: false,
    rollupOptions: { input: resolve(import.meta.dirname, 'src/page/viewer.html') },
  },
});
