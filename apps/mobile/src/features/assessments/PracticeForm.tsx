import { MODEL_KINDS, QUESTION_KINDS } from '@anatomy-lab/anatomy-domain';
import type { AssessmentMode, PracticeSettings, QuestionKind } from '@anatomy-lab/api-client';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Choice, Notice, TextField, Toggle } from '../../components';
import { type MessageKey, useT } from '../../i18n';
import { SPACE } from '../../theme';
import { useModels } from '../anatomy/api';

const MODES: AssessmentMode[] = ['PRACTICE', 'EXAM'];

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

/**
 * Práctica libre en la app: tipos de pregunta, modelo 3D, número de preguntas y modo. El
 * alcance por sistema o región y los límites de tiempo se eligen en la web.
 */
export function PracticeForm({
  pending,
  onStart,
}: {
  pending: boolean;
  onStart: (settings: PracticeSettings) => void;
}) {
  const t = useT();
  const models = useModels().data ?? [];
  const [kinds, setKinds] = useState<QuestionKind[]>(['SYSTEM', 'REGION', 'RELATION']);
  const [asset, setAsset] = useState('');
  const [count, setCount] = useState('10');
  const [mode, setMode] = useState<AssessmentMode>('PRACTICE');
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const needsModel = kinds.some((kind) => MODEL_KINDS.includes(kind));

  const submit = () => {
    if (kinds.length === 0) return setProblem('assessments.needKinds');
    if (needsModel && !asset) return setProblem('assessments.needModel');
    setProblem(null);
    const parsed = Number.parseInt(count, 10);
    onStart({
      kinds,
      asset: asset || null,
      question_count: Math.min(50, Math.max(1, Number.isFinite(parsed) ? parsed : 10)),
      mode,
      system_codes: [],
      region_codes: [],
      time_limit_minutes: null,
      station_seconds: null,
      // Contenido real: el ficticio solo existe en los datos de desarrollo.
      fictitious: false,
    });
  };

  return (
    <View style={styles.form} testID="practice-form">
      <AppText variant="heading">{t('assessments.practice')}</AppText>
      <AppText variant="muted">{t('assessments.practiceHint')}</AppText>
      {QUESTION_KINDS.map((kind) => (
        <Toggle
          key={kind}
          label={t(`assessments.kinds.${kind}`)}
          checked={kinds.includes(kind)}
          onChange={() => setKinds(toggle(kinds, kind))}
          testID={`practice-kind-${kind}`}
        />
      ))}
      {models.length > 0 ? (
        <Choice
          label={t('assessments.model')}
          value={asset}
          options={models.map((model) => ({ value: model.id, label: model.title }))}
          onChange={setAsset}
          testID="practice-model"
        />
      ) : null}
      <TextField
        label={t('assessments.count')}
        value={count}
        onChangeText={setCount}
        keyboardType="number-pad"
        testID="practice-count"
      />
      <Choice
        label={t('assessments.mode')}
        value={mode}
        options={MODES.map((value) => ({
          value,
          label: value === 'EXAM' ? t('assessments.exam') : t('assessments.practiceMode'),
        }))}
        onChange={setMode}
        testID="practice-mode"
      />
      <AppText variant="small">{t('assessments.scopeOnWeb')}</AppText>
      {problem ? <Notice tone="warning" text={t(problem)} /> : null}
      <Button
        label={t('assessments.start')}
        busy={pending}
        onPress={submit}
        testID="practice-start"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACE.sm },
});
