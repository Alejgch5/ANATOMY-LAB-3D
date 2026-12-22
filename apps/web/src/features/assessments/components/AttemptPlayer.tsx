import type { Attempt, AttemptAnswer, AttemptItem } from '@anatomy-lab/api-client';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { useLocale, useT } from '../../../i18n';
import { describeError } from '../../../utils/errors';
import { localName } from '../../atlas/text';
import { useAttemptActions } from '../api';
import { formatClock, MODEL_KINDS, secondsUntil, stationDeadline } from '../text';
import { Feedback, ReviewNotice } from './Feedback';
import { LazyQuizViewer } from './LazyQuizViewer';

/** Hora actual que se actualiza cada segundo mientras ``active`` (cronómetros). */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

interface Draft {
  option?: string;
  structureId?: string | null;
  text?: string;
}

function draftFrom(item: AttemptItem): Draft {
  return {
    option: item.answer?.option,
    structureId: item.answer?.structure_id ?? null,
    text: item.answer?.text ?? '',
  };
}

function answerFrom(item: AttemptItem, draft: Draft): AttemptAnswer | null {
  if (item.kind === 'IDENTIFY_3D')
    return draft.structureId ? { structure_id: draft.structureId } : null;
  if (item.kind === 'SPOTTER') return { text: draft.text ?? '' };
  return draft.option ? { option: draft.option } : null;
}

/** Intento en curso: una pregunta cada vez, con su respuesta y (en práctica) su corrección. */
export function AttemptPlayer({ attempt }: { attempt: Attempt }) {
  const first = attempt.items[0];
  return first ? <Player attempt={attempt} first={first} /> : null;
}

function Player({ attempt, first }: { attempt: Attempt; first: AttemptItem }) {
  const t = useT();
  const locale = useLocale();
  const actions = useAttemptActions(attempt.id);
  const items = attempt.items;
  const firstOpen = items.findIndex((item) => item.answered_at === null);
  const [position, setPosition] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() =>
    Object.fromEntries(items.map((item) => [item.position, draftFrom(item)])),
  );
  const [confirmFinish, setConfirmFinish] = useState(false);
  const item = items[position] ?? first;
  const draft = drafts[item.position] ?? {};
  const now = useNow(
    attempt.deadline !== null || items.some((entry) => entry.station_seconds !== null),
  );
  const practice = attempt.mode === 'PRACTICE';
  const answered = item.answered_at !== null;
  const station = stationDeadline(item);
  const stationLeft = station ? secondsUntil(station, now) : null;
  const stationOver = stationLeft !== null && stationLeft <= 0;
  const timeLeft = attempt.deadline ? secondsUntil(attempt.deadline, now) : null;
  const locked = (practice && answered) || stationOver;
  const hasModel =
    attempt.asset !== null && items.some((entry) => MODEL_KINDS.includes(entry.kind));
  const isModel = MODEL_KINDS.includes(item.kind);
  const opened = useRef(new Set<number>());
  const advanced = useRef(new Set<number>());
  const expiredReload = useRef(false);
  const openItem = actions.open.mutate;
  const { reload } = actions;

  // Una estación de spotter con tiempo empieza a contar al mostrarla (lo registra el servidor).
  useEffect(() => {
    if (!item.station_seconds || item.opened_at || opened.current.has(item.position)) return;
    opened.current.add(item.position);
    openItem(item.position);
  }, [item.position, item.station_seconds, item.opened_at, openItem]);

  // Al acabarse el tiempo de la estación se pasa a la siguiente (una vez), como en un spotter.
  useEffect(() => {
    if (!station) return undefined;
    const deadline = new Date(station).getTime();
    const timer = window.setInterval(() => {
      if (Date.now() < deadline || advanced.current.has(item.position)) return;
      advanced.current.add(item.position);
      window.clearInterval(timer);
      setPosition((current) =>
        current === item.position && current < items.length - 1 ? current + 1 : current,
      );
    }, 500);
    return () => window.clearInterval(timer);
  }, [station, item.position, items.length]);

  // El plazo del examen lo aplica el servidor: al vencer, se vuelve a pedir el intento.
  useEffect(() => {
    if (timeLeft === null || timeLeft > 0 || expiredReload.current) return;
    expiredReload.current = true;
    void reload();
  }, [timeLeft, reload]);

  function updateDraft(change: Draft) {
    setDrafts((current) => ({
      ...current,
      [item.position]: { ...current[item.position], ...change },
    }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const answer = answerFrom(item, draft);
    if (!answer || locked) return;
    actions.answer.mutate({ position: item.position, answer });
  }

  function finish() {
    const pending = items.some((entry) => entry.answered_at === null);
    if (pending && !confirmFinish) {
      setConfirmFinish(true);
      return;
    }
    actions.finish.mutate();
  }

  const feedback = item.feedback;
  const highlight =
    item.kind === 'SPOTTER'
      ? item.highlight
      : feedback && item.kind === 'IDENTIFY_3D'
        ? feedback.structures.map((entry) => entry.id)
        : [];
  const answerError = actions.answer.error ?? actions.finish.error;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">
          {t('assessments.attempt.question', { position: position + 1, total: items.length })} ·{' '}
          {t('assessments.attempt.answered', { count: attempt.answered_count })}
        </p>
        <div className="flex flex-wrap gap-3 text-sm font-medium" aria-live="polite">
          {timeLeft !== null ? (
            <span data-testid="exam-timer">
              {t('assessments.attempt.timeLeft', { time: formatClock(timeLeft) })}
            </span>
          ) : null}
          {stationLeft !== null && !stationOver ? (
            <span data-testid="station-timer">
              {t('assessments.attempt.stationLeft', { time: formatClock(stationLeft) })}
            </span>
          ) : null}
        </div>
      </div>

      <nav aria-label={t('assessments.attempt.title')} className="flex flex-wrap gap-1">
        {items.map((entry, index) => (
          <button
            key={entry.position}
            type="button"
            onClick={() => setPosition(index)}
            aria-current={index === position ? 'step' : undefined}
            aria-label={t('assessments.attempt.question', {
              position: index + 1,
              total: items.length,
            })}
            className={`size-8 rounded-md border text-xs font-medium ${
              index === position
                ? 'border-brand bg-brand text-brand-fg'
                : entry.answered_at
                  ? 'border-brand/40 bg-brand/10'
                  : 'border-border'
            }`}
          >
            {index + 1}
          </button>
        ))}
      </nav>

      <form onSubmit={submit} className="space-y-4" aria-labelledby={`prompt-${item.position}`}>
        <div className="space-y-1">
          <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
            {t(`assessments.kinds.${item.kind}`)}
          </p>
          <h2 id={`prompt-${item.position}`} className="text-xl font-semibold">
            {localName(item.prompt, locale)}
          </h2>
          <ReviewNotice status={item.academic_status} />
        </div>

        {item.options.length > 0 ? (
          <ChoiceOptions
            item={item}
            value={draft.option}
            disabled={locked}
            onChange={(option) => updateDraft({ option })}
          />
        ) : null}

        {hasModel ? (
          <div className={isModel ? '' : 'hidden'}>
            <p className="mb-2 text-sm text-fg-muted">
              {item.kind === 'SPOTTER'
                ? t('assessments.attempt.spotterHint')
                : t('assessments.attempt.pickHint')}
            </p>
            <LazyQuizViewer
              assetId={attempt.asset?.id ?? ''}
              questionKey={String(item.position)}
              highlight={isModel ? highlight : []}
              pickable={item.kind === 'IDENTIFY_3D' && !locked}
              picked={item.kind === 'IDENTIFY_3D' ? (draft.structureId ?? null) : null}
              onPick={(structureId) => updateDraft({ structureId })}
            />
          </div>
        ) : null}

        {item.kind === 'IDENTIFY_3D' ? (
          <p className="text-sm" role="status">
            {draft.structureId
              ? t('assessments.attempt.picked')
              : t('assessments.attempt.nothingPicked')}
          </p>
        ) : null}

        {item.kind === 'SPOTTER' ? (
          <SpotterAnswer
            value={draft.text ?? ''}
            disabled={locked}
            onChange={(text) => updateDraft({ text })}
          />
        ) : null}

        {stationOver && !answered ? (
          <Alert tone="info">{t('assessments.attempt.stationOver')}</Alert>
        ) : null}

        {!locked ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!answerFrom(item, draft) || actions.answer.isPending}>
              {answered ? t('assessments.attempt.change') : t('assessments.attempt.answer')}
            </Button>
            {!practice && answered ? (
              <span className="text-sm text-fg-muted" role="status">
                {t('assessments.attempt.saved')}
              </span>
            ) : null}
          </div>
        ) : null}
      </form>

      {answerError ? <Alert tone="error">{describeError(answerError, t)}</Alert> : null}
      {feedback ? <Feedback item={item} feedback={feedback} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex gap-2">
          <Button
            variant="secondary"
            disabled={position === 0}
            onClick={() => setPosition(position - 1)}
          >
            {t('assessments.attempt.previous')}
          </Button>
          <Button
            variant="secondary"
            disabled={position >= items.length - 1}
            onClick={() => setPosition(position + 1)}
          >
            {t('assessments.attempt.next')}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {confirmFinish ? (
            <span className="text-sm text-warning" role="alert">
              {t('assessments.attempt.finishConfirm')}
            </span>
          ) : null}
          <Button onClick={finish} disabled={actions.finish.isPending}>
            {actions.finish.isPending
              ? t('assessments.attempt.finishing')
              : t('assessments.attempt.finish')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChoiceOptions({
  item,
  value,
  disabled,
  onChange,
}: {
  item: AttemptItem;
  value: string | undefined;
  disabled: boolean;
  onChange: (option: string) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const name = useId();
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">{t('assessments.attempt.chooseOption')}</legend>
      {item.options.map((option) => (
        <label
          key={option.id}
          className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 has-checked:border-brand has-checked:bg-brand/10"
        >
          <input
            type="radio"
            name={name}
            value={option.id}
            checked={value === option.id}
            onChange={() => onChange(option.id)}
          />
          <span>{localName(option.label, locale)}</span>
        </label>
      ))}
    </fieldset>
  );
}

function SpotterAnswer({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (text: string) => void;
}) {
  const t = useT();
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {t('assessments.attempt.nameLabel')}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={255}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        placeholder={t('assessments.attempt.namePlaceholder')}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2"
      />
    </div>
  );
}
