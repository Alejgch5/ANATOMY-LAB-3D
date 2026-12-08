import type { Locale } from '../i18n';

const LOCALE_TAGS: Record<Locale, string> = { es: 'es-ES', en: 'en-GB' };

export function formatDate(locale: Locale, isoDate: string): string {
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: 'long' }).format(
    new Date(isoDate),
  );
}

export function formatDateTime(locale: Locale, isoDate: string): string {
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale], {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(isoDate));
}
