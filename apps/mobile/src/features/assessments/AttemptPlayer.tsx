import {
  formatClock,
  MODEL_KINDS,
  percent,
  secondsUntil,
  stationDeadline,
} from '@anatomy-lab/anatomy-domain';
import type { Attempt, AttemptAnswer, AttemptItem } from '@anatomy-lab/api-client';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Choice, Notice, Screen, TextField } from '../../components';
import { useNow } from '../../hooks/useNow';
import { localized, type MessageKey, useLocale, useT } from '../../i18n';
import { SPACE } from '../../theme';
import { useAttemptActions } from './api';
import { Feedback } from './Feedback';
import { QuestionViewer } from './QuestionViewer';

function firstPending(attempt: Attempt): number {
  const index = attempt.items.findIndex((item) => !item.answer);
  return index === -1 ? 0 : index;
}

function nameOf(attempt: Attempt, structureId: string | null, locale: 'es' | 'en'): string {
  if (!structureId) return '';
  for (const item of attempt.items) {
    const found = item.feedback?.structures.find((structure) => structure.id === structureId);
    if (found) return localized(found.name, locale);
  }
  return '';
}

/** Resultados del intento terminado: puntuación y repaso de cada pregunta. */
function Results({ attempt }: { attempt: Attempt }) {
  const t = useT();
  const locale = useLocale();
  const correct = attempt.correct_count ?? 0;
  return (
    <Screen testID="attempt-results">
      <AppText variant="title">{t('assessments.results')}</AppText>
      <AppText variant="heading">
        {t('assessments.score', {
          correct,
          total: attempt.question_count,
          percent: percent(correct, attempt.question_count),
        })}
      </AppText>
      {attempt.passed !== null ? (
        <Notice
          tone={attempt.passed ? 'success' : 'warning'}
          text={attempt.passed ? t('assessments.passed') : t('assessments.failed')}
        />
      ) : null}
      {attempt.status === 'EXPIRED' ? (
        <Notice tone="warning" text={t('assessments.expired')} />
      ) : null}
      {attempt.items.map((item) => (
        <View key={item.position} style={styles.review}>
          <AppText variant="label">
            {t('assessments.question', {
              current: item.position + 1,
              total: attempt.question_count,
            })}
          </AppText>
          <AppText>{localized(item.prompt, locale)}</AppText>
          <Feedback item={item} />
        </View>
      ))}
    </Screen>
  );
}

/** Responde las preguntas de un intento (cuestionario, identificación 3D, spotter y casos). */
export function AttemptPlayer({ attempt }: { attempt: Attempt }) {
  const t = useT();
  const locale = useLocale();
  const actions = useAttemptActions(attempt.id);
  const [index, setIndex] = useState(() => firstPending(attempt));
  const [choice, setChoice] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState('');
  const opened = useRef(new Set<number>());
  const item: AttemptItem | undefined = attempt.items[index];
  const finished = attempt.status !== 'IN_PROGRESS';
  const practice = attempt.mode === 'PRACTICE';
  const station = item ? stationDeadline(item) : null;
  const now = useNow(!finished && (attempt.deadline !== null || station !== null));
  const timeLeft = attempt.deadline ? secondsUntil(attempt.deadline, now) : null;
  const stationLeft = station ? secondsUntil(station, now) : null;
  const hasModel =
    attempt.asset !== null && attempt.items.some((entry) => MODEL_KINDS.includes(entry.kind));

  // Las estaciones con tiempo empiezan a contar cuando se muestran (el servidor fija la hora).
  useEffect(() => {
    if (!item || finished || !item.station_seconds || item.opened_at) return;
    if (opened.current.has(item.position)) return;
    opened.current.add(item.position);
    actions.open.mutate(item.position);
  }, [item, finished, actions.open]);

  // Al vencer el plazo, el servidor da el intento por terminado.
  useEffect(() => {
    if (timeLeft !== null && timeLeft <= 0 && !finished) void actions.reload();
  }, [timeLeft, finished, actions]);

  if (finished || !item) return <Results attempt={attempt} />;

  const answered = item.answer !== null;
  const stationOver = stationLeft !== null && stationLeft <= 0;
  const locked = (practice && answered) || stationOver;
  const isModel = MODEL_KINDS.includes(item.kind);
  const answer: AttemptAnswer | null =
    item.kind === 'IDENTIFY_3D'
      ? picked
        ? { structure_id: picked }
        : null
      : item.kind === 'SPOTTER'
        ? text.trim()
          ? { text: text.trim() }
          : null
        : choice
          ? { option: choice }
          : null;

  const go = (next: number) => {
    setIndex(next);
    setChoice(null);
    setPicked(null);
    setText('');
  };
  const last = index === attempt.items.length - 1;

  return (
    <Screen testID="attempt-player">
      <View style={styles.header}>
        <AppText variant="label">
          {t('assessments.question', { current: index + 1, total: attempt.question_count })}
        </AppText>
        {timeLeft !== null ? (
          <AppText variant="label" testID="attempt-timer">
            {t('assessments.timeLeft', { time: formatClock(timeLeft) })}
          </AppText>
        ) : null}
      </View>
      {stationLeft !== null && !stationOver ? (
        <AppText variant="small">{formatClock(stationLeft)}</AppText>
      ) : null}
      <AppText variant="heading">{localized(item.prompt, locale)}</AppText>
      <AppText variant="small">{t(`assessments.kinds.${item.kind}` as MessageKey)}</AppText>
      {hasModel && attempt.asset ? (
        <View style={isModel ? styles.viewer : styles.hidden} testID="question-viewer">
          <QuestionViewer
            assetId={attempt.asset.id}
            questionKey={`${item.position}`}
            highlight={item.kind === 'SPOTTER' ? item.highlight : []}
            pickable={item.kind === 'IDENTIFY_3D' && !locked}
            onPick={setPicked}
          />
        </View>
      ) : null}
      {item.kind === 'IDENTIFY_3D' ? (
        <AppText variant="muted">
          {picked
            ? t('assessments.chosen', { name: nameOf(attempt, picked, locale) || '✓' })
            : t('assessments.tapStructure')}
        </AppText>
      ) : null}
      {item.kind === 'SPOTTER' ? (
        <TextField
          label={t('assessments.typeName')}
          value={text}
          onChangeText={setText}
          editable={!locked}
          autoCorrect={false}
          testID="spotter-answer"
        />
      ) : null}
      {item.options.length > 0 ? (
        <Choice
          label={t('assessments.answer')}
          value={choice ?? item.answer?.option ?? ''}
          options={item.options.map((option) => ({
            value: option.id,
            label: localized(option.label, locale),
          }))}
          onChange={(value) => {
            if (!locked) setChoice(value);
          }}
          testID="question-options"
        />
      ) : null}
      {stationOver && !answered ? <Notice tone="warning" text={t('assessments.expired')} /> : null}
      {!locked && !(practice && answered) ? (
        <Button
          label={t('assessments.answer')}
          disabled={!answer}
          busy={actions.answer.isPending}
          onPress={() => {
            if (answer) actions.answer.mutate({ position: item.position, answer });
          }}
          testID="question-answer"
        />
      ) : null}
      {practice && answered ? <Feedback item={item} /> : null}
      <View style={styles.header}>
        {index > 0 ? (
          <Button label={t('learning.previous')} variant="ghost" onPress={() => go(index - 1)} />
        ) : null}
        {last ? (
          <Button
            label={t('assessments.finish')}
            busy={actions.finish.isPending}
            onPress={() => actions.finish.mutate()}
            testID="attempt-finish"
          />
        ) : (
          <Button
            label={t('assessments.next')}
            variant="secondary"
            onPress={() => go(index + 1)}
            testID="question-next"
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  viewer: { height: 360, borderRadius: 12, overflow: 'hidden' },
  hidden: { height: 0, overflow: 'hidden' },
  review: { gap: SPACE.xs },
});
