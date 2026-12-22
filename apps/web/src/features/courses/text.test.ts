import type { GradebookItem } from '@anatomy-lab/api-client';
import { describe, expect, it } from 'vitest';

import { translate, type Translate } from '../../i18n';
import { makeActivityItem, makeAssessmentItem, makeCourseSummary } from '../../test/courses';
import {
  cellText,
  courseMeta,
  dateText,
  fromLocalInput,
  itemTitle,
  optionalInteger,
  personName,
  toLocalInput,
} from './text';

const t: Translate = (key, values) => translate('es', key, values);

const activity: GradebookItem = {
  id: 'i1',
  kind: 'ACTIVITY',
  module: 'm1',
  title: null,
  due_at: null,
  group_ids: [],
};
const assessment: GradebookItem = { ...activity, id: 'i2', kind: 'ASSESSMENT' };

describe('textos de la plataforma universitaria', () => {
  it('describe cada celda de las calificaciones', () => {
    expect(cellText(null, activity, t, 'es')).toBe('No asignado');
    expect(cellText({ status: 'NOT_STARTED' }, activity, t, 'es')).toBe('Sin empezar');
    expect(cellText({ status: 'IN_PROGRESS' }, activity, t, 'es')).toBe('En curso');
    expect(cellText({ status: 'IN_PROGRESS', position: 0, step_count: 4 }, activity, t, 'es')).toBe(
      'En curso · 1/4',
    );
    expect(cellText({ status: 'COMPLETED', late: false }, activity, t, 'es')).toBe('Completada');
    expect(cellText({ attempts: 0 }, assessment, t, 'es')).toBe('Sin empezar');
    expect(cellText({ attempts: 1, in_progress_attempt: 'x' }, assessment, t, 'es')).toBe(
      'En curso · 1 intento',
    );
    expect(cellText({ attempts: 1, best_score: 40, passed: false }, assessment, t, 'es')).toBe(
      '40 % · No aprobada · 1 intento',
    );
    expect(cellText({ attempts: 3, best_score: 82.5, passed: null }, assessment, t, 'es')).toBe(
      '82,5 % · 3 intentos',
    );
  });

  it('nombres, títulos y metadatos', () => {
    expect(personName({ id: '1', first_name: 'Ana', last_name: '' })).toBe('Ana');
    expect(personName({ id: '1', first_name: '', last_name: '', email: 'a@example.com' })).toBe(
      'a@example.com',
    );
    expect(personName({ id: '1', first_name: '', last_name: '' })).toBe('');
    expect(itemTitle(makeActivityItem(), 'en')).toBe('[FICTITIOUS] Arm lesson');
    expect(itemTitle(makeAssessmentItem(), 'es')).toBe('[FICTICIO] Control del brazo');
    expect(itemTitle(makeActivityItem({ activity: null }), 'es')).toBe('');
    expect(courseMeta(makeCourseSummary({ code: '', term: '', status: 'DRAFT' }), t)).toBe(
      'Borrador',
    );
  });

  it('fechas de los formularios en la hora local', () => {
    expect(fromLocalInput('')).toBeNull();
    expect(fromLocalInput('no es una fecha')).toBeNull();
    const iso = fromLocalInput('2027-03-01T09:30');
    expect(iso).not.toBeNull();
    expect(toLocalInput(iso)).toBe('2027-03-01T09:30');
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('no es una fecha')).toBe('');
    expect(dateText(null, 'es')).toBe('');
    expect(optionalInteger('12')).toBe(12);
    expect(optionalInteger('')).toBeNull();
  });
});
