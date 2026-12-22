/**
 * Trazas de diagnóstico de la variante de pruebas: solo con EXPO_PUBLIC_E2E_TRACE=1 (lo pone el
 * flujo de la CI al empaquetar la app). Van al registro del sistema (logcat en Android), que la
 * CI muestra cuando falla un flujo, porque sus artefactos no siempre se pueden consultar. En las
 * demás compilaciones no hacen nada.
 */
export function trace(message: string): void {
  if (process.env.EXPO_PUBLIC_E2E_TRACE === '1') console.info(`[traza] ${message}`);
}
