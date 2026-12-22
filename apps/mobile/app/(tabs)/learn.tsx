import type { Assessment, LearningItemSummary, StartAttemptRequest } from '@anatomy-lab/api-client';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Badge,
  Button,
  ErrorState,
  ListItem,
  LoadingState,
  Notice,
  Screen,
} from '../../src/components';
import { usePublishedAssessments, useStartAttempt } from '../../src/features/assessments/api';
import { PracticeForm } from '../../src/features/assessments/PracticeForm';
import { useClinicalCases, useGuideActivities } from '../../src/features/learning/api';
import { localized, type Translate, useLocale, useT } from '../../src/i18n';
import { routes } from '../../src/navigation/routes';
import { useDownloadsStore } from '../../src/features/downloads/manager';
import { downloadedPacks } from '../../src/offline/content';
import { OfflineUnavailableError } from '../../src/offline/fallback';
import { useSessionStore } from '../../src/stores/session';
import { SPACE } from '../../src/theme';

function activityFacts(t: Translate, item: LearningItemSummary): string {
  return [
    t(`learning.kinds.${item.kind}`),
    t('learning.steps', { count: item.step_count }),
    t(`learning.levels.${item.level}`),
    t('learning.minutes', { count: item.estimated_minutes }),
  ].join(' · ');
}

function assessmentFacts(t: Translate, assessment: Assessment): string {
  return [
    assessment.mode === 'EXAM' ? t('assessments.exam') : t('assessments.practiceMode'),
    t('assessments.questions', { count: assessment.question_count }),
    assessment.time_limit_minutes
      ? t('assessments.minutes', { count: assessment.time_limit_minutes })
      : null,
    assessment.asset ? t('assessments.modelFacts', { title: assessment.asset.title }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Actividades guiadas (también sin conexión) y evaluaciones (con sesión y conexión). */
function Activities() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const guides = useGuideActivities();
  // Se vuelve a leer lo descargado tras cada descarga o borrado.
  useDownloadsStore((state) => state.revision);
  const downloaded = new Set(downloadedPacks().map((pack) => pack.assetId));

  if (guides.isPending) return <LoadingState />;
  if (guides.isError) {
    return guides.error instanceof OfflineUnavailableError ? (
      <Notice tone="warning" text={t('common.offlineUnavailable')} />
    ) : (
      <ErrorState onRetry={() => void guides.refetch()} />
    );
  }
  const { items, offline } = guides.data;
  return (
    <View>
      {offline ? <Notice tone="warning" text={t('learning.offlineList')} /> : null}
      {items.length === 0 ? <AppText variant="muted">{t('learning.noActivities')}</AppText> : null}
      {items.map((item) => (
        <ListItem
          key={`${item.kind}:${item.slug}`}
          title={localized(item.title, locale)}
          subtitle={activityFacts(t, item)}
          onPress={() => router.push(routes.activity(item.kind, item.slug))}
          right={
            <View style={styles.badges}>
              {item.asset && downloaded.has(item.asset.id) ? (
                <Badge label={t('learning.downloaded')} tone="success" />
              ) : null}
              {item.is_fictitious ? (
                <Badge label={t('common.fictitiousBadge')} tone="warning" />
              ) : null}
              {item.access === 'PLUS' ? <Badge label={t('learning.plusBadge')} /> : null}
            </View>
          }
          testID={`activity-${item.slug}`}
        />
      ))}
    </View>
  );
}

function Assessments() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const published = usePublishedAssessments();
  const cases = useClinicalCases(true);
  const start = useStartAttempt();

  const begin = (body: StartAttemptRequest) => {
    start.mutate(body, { onSuccess: (attempt) => router.push(routes.attempt(attempt.id)) });
  };

  return (
    <View style={styles.section}>
      <Notice tone="info" text={t('assessments.online')} />
      {start.isError ? (
        <Notice
          tone="danger"
          text={start.error.message || t('common.error')}
          testID="start-error"
        />
      ) : null}

      <AppText variant="heading">{t('assessments.published')}</AppText>
      {published.isPending ? <LoadingState /> : null}
      {published.isError ? <ErrorState onRetry={() => void published.refetch()} /> : null}
      {published.data?.length === 0 ? (
        <AppText variant="muted">{t('assessments.noPublished')}</AppText>
      ) : null}
      {published.data?.map((assessment) => (
        <View key={assessment.slug} style={styles.card}>
          <AppText variant="label">{localized(assessment.title, locale)}</AppText>
          <AppText variant="small">{assessmentFacts(t, assessment)}</AppText>
          <Button
            label={t('assessments.start')}
            variant="secondary"
            disabled={start.isPending}
            onPress={() => begin({ assessment: assessment.slug })}
            testID={`assessment-${assessment.slug}`}
          />
        </View>
      ))}

      <AppText variant="heading">{t('assessments.cases')}</AppText>
      <AppText variant="muted">{t('assessments.casesHint')}</AppText>
      {cases.data?.map((item) => (
        <View key={item.slug} style={styles.card}>
          <AppText variant="label">{localized(item.title, locale)}</AppText>
          <AppText variant="small">
            {t('assessments.questions', { count: item.step_count })}
          </AppText>
          {item.locked ? (
            // Caso del plan Plus sin el plan: se informa, sin compra dentro de la app (ADR 0049).
            <Notice tone="info" text={t('learning.plusCase')} testID={`case-${item.slug}-plus`} />
          ) : (
            <Button
              label={t('assessments.solve')}
              variant="secondary"
              disabled={start.isPending}
              onPress={() => begin({ case: item.slug })}
              testID={`case-${item.slug}`}
            />
          )}
        </View>
      ))}

      <PracticeForm pending={start.isPending} onStart={(practice) => begin({ practice })} />
    </View>
  );
}

export default function LearnScreen() {
  const t = useT();
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  return (
    <Screen testID="learn-screen">
      <AppText variant="heading">{t('learning.activities')}</AppText>
      <Activities />
      <AppText variant="title">{t('learning.assessments')}</AppText>
      {status === 'authenticated' ? (
        <Assessments />
      ) : status === 'offline' ? (
        <Notice tone="warning" text={t('assessments.online')} />
      ) : (
        <View style={styles.section}>
          <Notice tone="info" text={t('assessments.loginRequired')} />
          <Button label={t('auth.login')} onPress={() => router.push(routes.login)} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.md },
  badges: { flexDirection: 'row', gap: SPACE.xs },
  card: { gap: SPACE.xs, paddingVertical: SPACE.sm },
});
