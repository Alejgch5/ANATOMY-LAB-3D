import type {
  AssessmentMode,
  CourseAssessmentConfig,
  CourseDetail,
  CourseItem,
  CourseModule,
  QuestionKind,
  ResultsVisibility,
} from '@anatomy-lab/api-client';
import { type FormEvent, useId, useState } from 'react';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { TextField } from '../../../components/ui/TextField';
import { useLocale, useT } from '../../../i18n';
import { apiFieldError, describeError } from '../../../utils/errors';
import { useRegions, useSystems } from '../../atlas/api';
import { localName } from '../../atlas/text';
import { MODEL_KINDS, QUESTION_KINDS } from '../../assessments/text';
import { useLearningItems } from '../../learning/api';
import { useAssets } from '../../viewer/api';
import { useCourseActions } from '../api';
import { fromLocalInput, optionalInteger, toLocalInput } from '../text';

export const SELECT =
  'mt-1 w-full rounded-lg border border-border-strong bg-surface-raised px-3 py-2 text-sm text-fg';
const MODES: AssessmentMode[] = ['PRACTICE', 'EXAM'];
const VISIBILITIES: ResultsVisibility[] = ['IMMEDIATE', 'AFTER_CLOSE'];

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

// --- Fechas, intentos y grupos (comunes a actividades y evaluaciones) ---------------------------

interface Schedule {
  notes: string;
  availableFrom: string;
  dueAt: string;
  maxAttempts: string;
  resultsVisibility: ResultsVisibility;
  groups: string[];
}

function scheduleFrom(item?: CourseItem): Schedule {
  return {
    notes: item?.notes ?? '',
    availableFrom: toLocalInput(item?.available_from),
    dueAt: toLocalInput(item?.due_at),
    maxAttempts: item?.max_attempts ? String(item.max_attempts) : '',
    resultsVisibility: item?.results_visibility ?? 'IMMEDIATE',
    groups: item?.group_ids ?? [],
  };
}

function scheduleBody(schedule: Schedule, assessment: boolean) {
  return {
    notes: schedule.notes,
    available_from: fromLocalInput(schedule.availableFrom),
    due_at: fromLocalInput(schedule.dueAt),
    max_attempts: assessment ? optionalInteger(schedule.maxAttempts) : null,
    results_visibility: assessment ? schedule.resultsVisibility : ('IMMEDIATE' as const),
    groups: schedule.groups,
  };
}

function ScheduleFields({
  course,
  value,
  onChange,
  assessment,
  error,
}: {
  course: CourseDetail;
  value: Schedule;
  onChange: (next: Schedule) => void;
  assessment: boolean;
  error: unknown;
}) {
  const t = useT();
  const ids = useId();
  const set = (patch: Partial<Schedule>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium">
        {t('courses.content.notes')}
        <textarea
          className={`${SELECT} min-h-20`}
          value={value.notes}
          maxLength={2000}
          onChange={(event) => set({ notes: event.target.value })}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('courses.content.availableFrom')}
          type="datetime-local"
          value={value.availableFrom}
          error={apiFieldError(error, 'available_from')}
          onChange={(event) => set({ availableFrom: event.target.value })}
        />
        <TextField
          label={t('courses.content.dueAt')}
          type="datetime-local"
          value={value.dueAt}
          error={apiFieldError(error, 'due_at')}
          onChange={(event) => set({ dueAt: event.target.value })}
        />
      </div>
      {assessment ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('courses.content.maxAttempts')}
            hint={t('courses.content.maxAttemptsHint')}
            type="number"
            min={1}
            max={20}
            value={value.maxAttempts}
            error={apiFieldError(error, 'max_attempts')}
            onChange={(event) => set({ maxAttempts: event.target.value })}
          />
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">
              {t('courses.content.resultsVisibility')}
            </legend>
            {VISIBILITIES.map((visibility) => (
              <label key={visibility} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name={`${ids}-visibility`}
                  className="mt-1"
                  checked={value.resultsVisibility === visibility}
                  onChange={() => set({ resultsVisibility: visibility })}
                />
                {t(`courses.content.visibility.${visibility}`)}
              </label>
            ))}
            {apiFieldError(error, 'results_visibility') ? (
              <p className="text-sm text-danger">{apiFieldError(error, 'results_visibility')}</p>
            ) : null}
          </fieldset>
        </div>
      ) : null}
      {course.groups.length > 0 ? (
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t('courses.content.groups')}</legend>
          <p className="text-xs text-fg-muted">{t('courses.content.groupsHint')}</p>
          <div className="flex flex-wrap gap-4">
            {course.groups.map((group) => (
              <label key={group.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={value.groups.includes(group.id)}
                  onChange={() => set({ groups: toggle(value.groups, group.id) })}
                />
                {group.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
    </div>
  );
}

// --- Añadir una actividad publicada ----------------------------------------------------------------

export function AddActivityForm({
  course,
  module,
  onDone,
}: {
  course: CourseDetail;
  module: CourseModule;
  onDone: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { createItem } = useCourseActions(course.id);
  // Un curso FICTICIO solo usa contenido FICTICIO y uno real, solo contenido real (ADR 0046).
  const activities = (useLearningItems().data ?? []).filter(
    (activity) => activity.is_fictitious === course.institution.is_fictitious,
  );
  const [choice, setChoice] = useState('');
  const [schedule, setSchedule] = useState<Schedule>(scheduleFrom());
  const [problem, setProblem] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const activity = activities.find((entry) => `${entry.kind}:${entry.slug}` === choice);
    if (!activity) {
      setProblem(t('courses.content.needActivity'));
      return;
    }
    setProblem('');
    createItem.mutate(
      {
        module: module.id,
        kind: 'ACTIVITY',
        activity_kind: activity.kind,
        activity_slug: activity.slug,
        ...scheduleBody(schedule, false),
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border p-4">
      <h4 className="font-semibold">{t('courses.content.addActivity')}</h4>
      <label className="block text-sm font-medium">
        {t('courses.content.activity')}
        <select className={SELECT} value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">{t('courses.content.chooseActivity')}</option>
          {activities.map((activity) => (
            <option key={activity.id} value={`${activity.kind}:${activity.slug}`}>
              {t(`learning.kinds.${activity.kind}`)} · {localName(activity.title, locale)}
            </option>
          ))}
        </select>
      </label>
      <ScheduleFields
        course={course}
        value={schedule}
        onChange={setSchedule}
        assessment={false}
        error={createItem.error}
      />
      {problem ? <Alert tone="error">{problem}</Alert> : null}
      {createItem.isError ? <Alert tone="error">{describeError(createItem.error, t)}</Alert> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={createItem.isPending}>
          {t('courses.common.add')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('courses.common.cancel')}
        </Button>
      </div>
    </form>
  );
}

// --- Añadir una evaluación del curso ----------------------------------------------------------------

export function AddAssessmentForm({
  course,
  module,
  onDone,
}: {
  course: CourseDetail;
  module: CourseModule;
  onDone: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const ids = useId();
  const { createItem } = useCourseActions(course.id);
  const systems = useSystems().data ?? [];
  const regions = useRegions().data ?? [];
  const assets = useAssets().data ?? [];
  const [title, setTitle] = useState('');
  const [kinds, setKinds] = useState<QuestionKind[]>(['SYSTEM', 'REGION']);
  const [systemCodes, setSystemCodes] = useState<string[]>([]);
  const [regionCodes, setRegionCodes] = useState<string[]>([]);
  const [asset, setAsset] = useState('');
  const [count, setCount] = useState('10');
  const [mode, setMode] = useState<AssessmentMode>('EXAM');
  const [timeLimit, setTimeLimit] = useState('');
  const [stationSeconds, setStationSeconds] = useState('');
  const [passing, setPassing] = useState('');
  const [schedule, setSchedule] = useState<Schedule>(scheduleFrom());
  const [problem, setProblem] = useState('');
  const needsModel = kinds.some((kind) => MODEL_KINDS.includes(kind));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (kinds.length === 0) {
      setProblem(t('assessments.practice.needKinds'));
      return;
    }
    if (needsModel && !asset) {
      setProblem(t('assessments.practice.needModel'));
      return;
    }
    setProblem('');
    const config: CourseAssessmentConfig = {
      title,
      kinds,
      system_codes: systemCodes,
      region_codes: regionCodes,
      asset: needsModel ? asset : null,
      question_count: Math.min(50, Math.max(1, optionalInteger(count) ?? 10)),
      mode,
      time_limit_minutes: optionalInteger(timeLimit),
      station_seconds: kinds.includes('SPOTTER') ? optionalInteger(stationSeconds) : null,
      passing_percent: optionalInteger(passing),
    };
    createItem.mutate(
      {
        module: module.id,
        kind: 'ASSESSMENT',
        assessment: config,
        ...scheduleBody(schedule, true),
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border p-4">
      <h4 className="font-semibold">{t('courses.content.addAssessment')}</h4>
      <TextField
        label={t('courses.content.assessmentTitle')}
        value={title}
        required
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('assessments.practice.kinds')}</legend>
        {QUESTION_KINDS.map((kind) => (
          <label key={kind} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={kinds.includes(kind)}
              onChange={() => setKinds(toggle(kinds, kind))}
            />
            <span>
              <span className="font-medium">{t(`assessments.kinds.${kind}`)}</span>
              <span className="block text-xs text-fg-muted">
                {t(`assessments.kindHints.${kind}`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t('assessments.practice.systems')}</legend>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {systems.map((system) => (
              <label key={system.code} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={systemCodes.includes(system.code)}
                  onChange={() => setSystemCodes(toggle(systemCodes, system.code))}
                />
                {localName(system.name, locale)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t('assessments.practice.regions')}</legend>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {regions.map((region) => (
              <label
                key={region.code}
                className={`flex items-center gap-2 text-sm ${region.parent ? 'pl-4' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={regionCodes.includes(region.code)}
                  onChange={() => setRegionCodes(toggle(regionCodes, region.code))}
                />
                {localName(region.name, locale)}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-xs text-fg-muted">{t('assessments.practice.scopeHint')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {needsModel ? (
          <label className="block text-sm font-medium">
            {t('assessments.practice.model')}
            <select className={SELECT} value={asset} onChange={(e) => setAsset(e.target.value)}>
              <option value="">{t('assessments.practice.noModel')}</option>
              {assets.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <TextField
          label={t('assessments.practice.count')}
          type="number"
          min={1}
          max={50}
          value={count}
          onChange={(event) => setCount(event.target.value)}
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('assessments.practice.mode')}</legend>
        {MODES.map((value) => (
          <label key={value} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name={`${ids}-mode`}
              className="mt-1"
              checked={mode === value}
              onChange={() => setMode(value)}
            />
            <span>
              <span className="font-medium">{t(`assessments.modes.${value}`)}</span>
              <span className="block text-xs text-fg-muted">
                {t(`assessments.modeHints.${value}`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label={t('assessments.practice.timeLimit')}
          type="number"
          min={1}
          max={180}
          value={timeLimit}
          onChange={(event) => setTimeLimit(event.target.value)}
        />
        {kinds.includes('SPOTTER') ? (
          <TextField
            label={t('assessments.practice.stationSeconds')}
            type="number"
            min={10}
            max={600}
            value={stationSeconds}
            onChange={(event) => setStationSeconds(event.target.value)}
          />
        ) : null}
        <TextField
          label={t('courses.content.passing')}
          type="number"
          min={1}
          max={100}
          value={passing}
          onChange={(event) => setPassing(event.target.value)}
        />
      </div>
      <ScheduleFields
        course={course}
        value={schedule}
        onChange={setSchedule}
        assessment
        error={createItem.error}
      />
      {problem ? <Alert tone="error">{problem}</Alert> : null}
      {createItem.isError ? <Alert tone="error">{describeError(createItem.error, t)}</Alert> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={createItem.isPending || title.trim() === ''}>
          {t('courses.common.add')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('courses.common.cancel')}
        </Button>
      </div>
    </form>
  );
}

// --- Editar un elemento ------------------------------------------------------------------------------

export function EditItemForm({
  course,
  item,
  onDone,
}: {
  course: CourseDetail;
  item: CourseItem;
  onDone: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { updateItem } = useCourseActions(course.id);
  const [schedule, setSchedule] = useState<Schedule>(scheduleFrom(item));
  const [title, setTitle] = useState(
    item.assessment ? localName(item.assessment.title, locale) : '',
  );
  const isAssessment = item.kind === 'ASSESSMENT';

  function submit(event: FormEvent) {
    event.preventDefault();
    updateItem.mutate(
      {
        itemId: item.id,
        body: {
          ...scheduleBody(schedule, isAssessment),
          ...(isAssessment ? { assessment: { title } } : {}),
        },
      },
      { onSuccess: onDone },
    );
  }

  const locked = describeError(updateItem.error, t);
  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border p-4">
      <h4 className="font-semibold">{t('courses.content.editItem')}</h4>
      {isAssessment ? (
        <TextField
          label={t('courses.content.assessmentTitle')}
          value={title}
          required
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
      ) : null}
      <ScheduleFields
        course={course}
        value={schedule}
        onChange={setSchedule}
        assessment={isAssessment}
        error={updateItem.error}
      />
      {updateItem.isError ? <Alert tone="error">{locked}</Alert> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={updateItem.isPending}>
          {t('courses.common.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('courses.common.cancel')}
        </Button>
      </div>
    </form>
  );
}
