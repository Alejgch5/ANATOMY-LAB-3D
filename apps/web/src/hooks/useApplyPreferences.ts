import { useEffect } from 'react';

import { usePreferencesStore } from '../stores/preferencesStore';

/** Refleja el tema y el idioma en <html> (clase .dark y atributo lang). */
export function useApplyPreferences(): void {
  const theme = usePreferencesStore((state) => state.theme);
  const locale = usePreferencesStore((state) => state.locale);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
}
