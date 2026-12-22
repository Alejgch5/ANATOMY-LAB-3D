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

/** Número con los decimales y el separador del idioma («83,3» en español). */
export function formatNumber(locale: Locale, value: number, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat(LOCALE_TAGS[locale], { maximumFractionDigits }).format(value);
}
