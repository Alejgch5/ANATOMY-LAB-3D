/**
 * ¿Es la edición estática (la web sin servidor, ADR 0056)? Lo fija `vite build --mode
 * static`; en el resto de builds es falso. Solo los avisos de la interfaz quedan en esos
 * paquetes: la API estática se carga desde main.tsx, que compara la variable directamente.
 */
export const STATIC_EDITION: boolean = import.meta.env.VITE_STATIC_EDITION === 'true';
