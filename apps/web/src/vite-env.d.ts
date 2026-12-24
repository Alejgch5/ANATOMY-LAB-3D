/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origen del backend si se sirve en otro dominio. Vacío = mismo origen. */
  readonly VITE_API_BASE_URL?: string;
  /** 'true' en la edición estática (vite build --mode static, ADR 0056). */
  readonly VITE_STATIC_EDITION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
