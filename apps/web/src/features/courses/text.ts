import type {
  CourseItem,
  CourseSummary,
  GradebookItem,
  GradeCell,
  Person,
  UserRef,
} from '@anatomy-lab/api-client';

import type { Locale, Translate } from '../../i18n';
import { formatDateTime, formatNumber } from '../../utils/format';
import { localName } from '../atlas/text';

/** Nombre para mostrar de una persona (nombre y apellidos; si no los hay, su correo). */
export function personName(person: Person | UserRef): string {
  const full = [person.first_name, person.last_name].filter(Boolean).join(' ');
  if (full) return full;
  return 'email' in person ? person.email : '';
}

export function itemTitle(item: CourseItem, locale: Locale): string {
  if (item.assessment) return localName(item.assessment.title, locale);
  if (item.activity) return localName(item.activity.title, locale);
  return '';
}

export function gradebookItemTitle(item: GradebookItem, locale: Locale): string {
  return item.title ? localName(item.title, locale) : '';
}

/** «ANAT-101 · 2026-2027 · Activo». */
export function courseMeta(course: CourseSummary, t: Translate): string {
  return [course.code, course.term, t(`courses.statuses.${course.status}`)]
    .filter(Boolean)
    .join(' · ');
}

export function percentText(value: number, locale: Locale, t: Translate): string {
  return t('courses.common.percent', { value: formatNumber(locale, value) });
}

export function dateText(value: string | null | undefined, locale: Locale): string {
  return value ? formatDateTime(locale, value) : '';
}

/** Valor de un <input type="datetime-local"> (hora local, sin segundos) a ISO 8601. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO 8601 al valor de un <input type="datetime-local"> en la hora local. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function optionalInteger(value: string): number | null {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Texto de una celda: avance de una actividad o intentos y mejor resultado de una evaluación. */
export function cellText(
  cell: GradeCell | null,
  item: GradebookItem,
  t: Translate,
  locale: Locale,
): string {
  if (cell === null) return t('courses.grades.notAssigned');
  if (item.kind === 'ACTIVITY') {
    if (cell.status === 'COMPLETED') {
      return [t('courses.grades.completed'), cell.late ? t('courses.grades.late') : null]
        .filter(Boolean)
        .join(' · ');
    }
    if (cell.status === 'IN_PROGRESS') {
      return cell.position != null && cell.step_count
        ? `${t('courses.grades.inProgress')} · ${cell.position + 1}/${cell.step_count}`
        : t('courses.grades.inProgress');
    }
    return t('courses.grades.notStarted');
  }
  const attempts = cell.attempts ?? 0;
  if (attempts === 0) return t('courses.grades.notStarted');
  const parts: string[] = [];
  if (cell.best_score != null) {
    parts.push(percentText(cell.best_score, locale, t));
    if (cell.passed != null) {
      parts.push(cell.passed ? t('courses.item.passed') : t('courses.item.failed'));
    }
  } else if (cell.in_progress_attempt) {
    parts.push(t('courses.grades.inProgress'));
  }
  parts.push(t('courses.grades.attempts', { count: attempts }));
  return parts.join(' · ');
}
