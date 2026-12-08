import { useT } from '../i18n';
import { usePreferencesStore, type Locale } from '../stores/preferencesStore';

const OPTIONS: {
  locale: Locale;
  short: string;
  labelKey: 'preferences.spanish' | 'preferences.english';
}[] = [
  { locale: 'es', short: 'ES', labelKey: 'preferences.spanish' },
  { locale: 'en', short: 'EN', labelKey: 'preferences.english' },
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
          aria-label={t(option.labelKey)}
          onClick={() => setLocale(option.locale)}
          className={[
            'rounded-md px-2 py-1 text-xs font-semibold transition-colors',
            locale === option.locale
              ? 'bg-brand text-brand-fg'
              : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
          ].join(' ')}
        >
          {option.short}
        </button>
      ))}
    </div>
  );
}
