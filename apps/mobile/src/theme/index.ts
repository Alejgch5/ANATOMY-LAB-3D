import { useColorScheme } from 'react-native';

import { usePreferences } from '../stores/preferences';
import { type ColorScheme, type Palette, PALETTES } from './tokens';

export * from './tokens';

/** Esquema efectivo: el elegido en los ajustes o, por defecto, el del sistema. */
export function useColorSchemeName(): ColorScheme {
  const preference = usePreferences((state) => state.theme);
  const system = useColorScheme();
  if (preference !== 'system') return preference;
  // Sin preferencia del sistema, oscuro: el tema destacado del documento maestro.
  return system === 'light' ? 'light' : 'dark';
}

export function usePalette(): Palette {
  return PALETTES[useColorSchemeName()];
}
