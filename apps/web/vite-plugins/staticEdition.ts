/**
 * Build de la edición estática, la web sin servidor (ADR 0056): copia junto a la web los datos
 * que exportó el backend (`datos/`) y los modelos 3D (`modelos/`), y añade a index.html la
 * descripción que claude.ai pide a sus páginas.
 */
import { access, cp } from 'node:fs/promises';
import { join } from 'node:path';

import type { Plugin } from 'vite';

export interface StaticEditionOptions {
  /** Salida de `manage.py export_static_edition`. */
  dataDir: string;
  /** Carpeta con los modelos 3D, con las mismas rutas que sus manifiestos. */
  modelsDir: string;
  /** Texto de <meta name="claude:search">: qué es la página y qué se hace en ella. */
  description: string;
}

function escapeAttribute(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function staticEdition({ dataDir, modelsDir, description }: StaticEditionOptions): Plugin {
  return {
    name: 'anatomy-lab:static-edition',
    apply: 'build',
    async buildStart() {
      try {
        await access(join(dataDir, 'indice.json'));
      } catch {
        this.error(
          `Falta la exportación de datos en ${dataDir}. Desde apps/backend: ` +
            'python manage.py export_static_edition --output ../web/.edicion-estatica/datos',
        );
      }
    },
    transformIndexHtml(html) {
      return html.replace(
        '</title>',
        `</title>\n    <meta name="claude:search" content="${escapeAttribute(description)}" />`,
      );
    },
    async writeBundle(options) {
      const outDir = options.dir;
      if (!outDir) {
        this.error('La edición estática necesita una carpeta de salida.');
      }
      await cp(dataDir, join(outDir, 'datos'), { recursive: true });
      await cp(modelsDir, join(outDir, 'modelos'), { recursive: true });
    },
  };
}
