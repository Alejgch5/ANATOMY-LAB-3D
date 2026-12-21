import type { AttemptItem } from '@anatomy-lab/api-client';
import { StyleSheet, View } from 'react-native';

import { AppText, Notice } from '../../components';
import { localized, useLocale, useT } from '../../i18n';
import { SPACE } from '../../theme';

/** Corrección de una pregunta: resultado, respuesta correcta, explicación y fuentes. */
export function Feedback({ item }: { item: AttemptItem }) {
  const t = useT();
  const locale = useLocale();
  const feedback = item.feedback;
  if (!feedback) return null;
  const correctOptions = item.options
    .filter((option) => feedback.correct_options.includes(option.id))
    .map((option) => localized(option.label, locale));
  const structures = feedback.structures.map((structure) => localized(structure.name, locale));
  const answer = [...correctOptions, ...structures].join(', ');
  const explanation = localized(feedback.explanation, locale);
  return (
    <View style={styles.box} testID="question-feedback">
      <Notice
        tone={feedback.is_correct ? 'success' : 'danger'}
        text={feedback.is_correct ? t('assessments.correct') : t('assessments.incorrect')}
      />
      {answer ? <AppText>{t('assessments.correctAnswer', { answer })}</AppText> : null}
      {explanation ? (
        <View style={styles.box}>
          <AppText variant="label">{t('assessments.explanation')}</AppText>
          <AppText>{explanation}</AppText>
        </View>
      ) : null}
      {feedback.sources.map((source, index) => (
        <AppText key={`${source.title}-${index}`} variant="small">
          {source.citation || source.title}
          {source.locator ? ` (${source.locator})` : ''}
        </AppText>
      ))}
      {item.academic_status !== 'APPROVED' && item.academic_status !== 'NOT_APPLICABLE' ? (
        <AppText variant="small">{t('assessments.review')}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: SPACE.sm } });
