import type { LabelsMode, QualityName } from '@anatomy-lab/viewer-core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const VIEWER_PREFERENCES_KEY = 'alab-viewer-preferences';

interface ViewerPreferencesState {
  /** Perfil elegido por el usuario (null = el que propone el dispositivo). */
  quality: QualityName | null;
  autoQuality: boolean;
  labels: LabelsMode;
  /** null = seguir la preferencia del sistema (prefers-reduced-motion). */
  animateCamera: boolean | null;
  setQuality: (quality: QualityName) => void;
  setAutoQuality: (autoQuality: boolean) => void;
  setLabels: (labels: LabelsMode) => void;
  setAnimateCamera: (animateCamera: boolean) => void;
}

/** Preferencias del visor persistidas en este navegador. */
export const useViewerPreferences = create<ViewerPreferencesState>()(
  persist(
    (set) => ({
      quality: null,
      autoQuality: true,
      labels: 'selection',
      animateCamera: null,
      setQuality: (quality) => set({ quality }),
      setAutoQuality: (autoQuality) => set({ autoQuality }),
      setLabels: (labels) => set({ labels }),
      setAnimateCamera: (animateCamera) => set({ animateCamera }),
    }),
    {
      name: VIEWER_PREFERENCES_KEY,
      version: 1,
      partialize: ({ quality, autoQuality, labels, animateCamera }) => ({
        quality,
        autoQuality,
        labels,
        animateCamera,
      }),
    },
  ),
);
