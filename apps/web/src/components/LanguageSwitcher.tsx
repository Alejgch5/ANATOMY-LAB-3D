import { useT } from '../i18n';
import { usePreferencesStore, type Locale } from '../stores/preferencesStore';

/**
 * Cada idioma se nombra en su propio idioma («Español», «English»), con su atributo `lang`, y
 * el nombre accesible empieza por el código visible (WCAG 2.5.3): quien usa control por voz
 * dice lo que ve («ES») y un lector de pantalla oye el nombre completo.
 */
const OPTIONS: { locale: Locale; short: string; name: string }[] = [
  { locale: 'es', short: 'ES', name: 'Español' },
  { locale: 'en', short: 'EN', name: 'English' },
];

export function LanguageSwitcher() {
  const t = useT();
  const locale = usePreferencesStore((state) => state.locale);
  const setLocale = usePreferencesStore((state) => state.setLocale);

  return (
    <div
      role="group"
      aria-label={t('preferences.language')}
      className="inline-flex rounded-lg border border-border p-0.5"
    >
      {OPTIONS.map((option) => (
        <button
          key={option.locale}
          type="button"
          lang={option.locale}
          aria-pressed={locale === option.locale}
          onClick={() => setLocale(option.locale)}
          className={[
            'rounded-md px-2 py-1 text-xs font-semibold transition-colors',
            locale === option.locale
              ? 'bg-brand text-brand-fg'
              : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
          ].join(' ')}
        >
          {option.short}
          <span className="sr-only"> ({option.name})</span>
        </button>
      ))}
    </div>
  );
}
