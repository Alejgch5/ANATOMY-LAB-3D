/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origen del backend si se sirve en otro dominio. Vacío = mismo origen. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
