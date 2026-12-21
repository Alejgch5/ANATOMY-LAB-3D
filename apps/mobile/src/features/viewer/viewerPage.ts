/**
 * Página del visor (packages/viewer-bridge): viaja como recurso de la app y se copia a la
 * carpeta anatomy-lab/ junto a los modelos, para que pueda leerlos con URL relativas (ADR 0041).
 * El nombre lleva el hash del recurso: una versión nueva de la app trae una página nueva.
 */
import viewerHtml from '@anatomy-lab/viewer-bridge/viewer.html';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import { fileAt, rootDirectory } from '../../offline/storage';

export interface ViewerPage {
  /** URI file:// de la página copiada. */
  uri: string;
  /** Carpeta a la que la WebView puede leer (iOS: allowingReadAccessToURL). */
  readAccess: string;
}

let prepared: Promise<ViewerPage> | null = null;

async function copyPage(): Promise<ViewerPage> {
  const asset = Asset.fromModule(viewerHtml);
  await asset.downloadAsync();
  const name = `viewer-${asset.hash ?? 'local'}.html`;
  const root = rootDirectory();
  const target = fileAt(name);
  if (!target.exists) {
    await new File(asset.localUri ?? asset.uri).copy(target);
    // Páginas de versiones anteriores de la app.
    for (const entry of root.list()) {
      if (entry instanceof File && /^viewer-.*\.html$/.test(entry.name) && entry.name !== name) {
        entry.delete();
      }
    }
  }
  return { uri: fileAt(name).uri, readAccess: root.uri };
}

export function prepareViewerPage(): Promise<ViewerPage> {
  prepared ??= copyPage().catch((error: unknown) => {
    prepared = null;
    throw error;
  });
  return prepared;
}
