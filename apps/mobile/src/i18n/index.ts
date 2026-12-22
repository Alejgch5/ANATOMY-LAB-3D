/**
 * Textos de la app en español e inglés con claves tipadas (como la web, ADR 0007). El plural
 * se elige con la regla de ambos idiomas (1 → «one»; el resto, también 0 → «other») sin
 * depender de Intl.PluralRules del motor de JavaScript.
 */
import { useCallback } from 'react';

import { type Locale, usePreferences } from '../stores/preferences';
import { en } from './messages/en';
import { es, type Messages } from './messages/es';

export type { Locale };

export const catalogs: Record<Locale, Messages> = { es, en };

export type PluralText = { readonly one: string; readonly other: string };
type MessageTree = { readonly [key: string]: string | PluralText | MessageTree };

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | PluralText
    ? `${Prefix}${K}`
    : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;
export type TranslationValues = Record<string, string | number>;
export type Translate = (key: MessageKey, values?: TranslationValues) => string;

function isPluralText(node: unknown): node is PluralText {
  return (
    typeof node === 'object' &&
    node !== null &&
    typeof (node as Partial<PluralText>).one === 'string' &&
    typeof (node as Partial<PluralText>).other === 'string'
  );
}

export function translate(locale: Locale, key: MessageKey, values?: TranslationValues): string {
  let node: string | PluralText | MessageTree | undefined = catalogs[locale];
  for (const part of key.split('.')) {
    node = typeof node === 'object' && !isPluralText(node) ? node[part] : undefined;
  }
  if (isPluralText(node)) node = Number(values?.count) === 1 ? node.one : node.other;
  if (typeof node !== 'string') return key;
  if (!values) return node;
  return node.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

export function useLocale(): Locale {
  return usePreferences((state) => state.locale);
}

export function useT(): Translate {
  const locale = useLocale();
  return useCallback<Translate>((key, values) => translate(locale, key, values), [locale]);
}

/** Texto en el idioma de la interfaz de un objeto {es, en} (cae al español si falta). */
export function localized(text: { es?: string; en?: string } | null | undefined, locale: Locale) {
  if (!text) return '';
  return (locale === 'en' ? text.en : text.es) || text.es || text.en || '';
}

/** Número con el formato del idioma (separador de miles). */
export function formatNumber(value: number, locale: Locale): string {
  const digits = Math.round(value).toString();
  const separator = locale === 'es' ? '.' : ',';
  // En español no se separan los números de cuatro cifras (RAE).
  if (locale === 'es' && digits.length <= 4) return digits;
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/** Tamaño de archivo legible (KB, MB) con coma decimal en español. */
export function formatBytes(bytes: number, locale: Locale): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 ? String(Math.round(value)) : value.toFixed(value < 10 ? 1 : 0);
  return `${locale === 'es' ? text.replace('.', ',') : text} ${units[unit]}`;
}

/**
 * Fecha y hora locales sin Intl (no todos los motores lo traen completo): «21/12/2026 10:05»
 * en español y «2026-12-21 10:05» en inglés (ISO, sin ambigüedad de orden).
 */
export function formatDateTime(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const two = (value: number) => String(value).padStart(2, '0');
  const day = two(date.getDate());
  const month = two(date.getMonth() + 1);
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  return locale === 'es'
    ? `${day}/${month}/${date.getFullYear()} ${time}`
    : `${date.getFullYear()}-${month}-${day} ${time}`;
}

/** Solo la fecha, con el mismo formato que formatDateTime. */
export function formatDate(iso: string, locale: Locale): string {
  const text = formatDateTime(iso, locale);
  return text === iso ? iso : text.slice(0, text.lastIndexOf(' '));
}
