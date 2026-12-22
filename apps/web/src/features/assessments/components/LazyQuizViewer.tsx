import { lazy, Suspense } from 'react';

import { Spinner } from '../../../components/ui/Spinner';
import { useT } from '../../../i18n';
import type { QuizViewerProps } from './QuizViewer';

// El visor (Three.js, React Three Fiber y Drei) se descarga solo si hay preguntas 3D.
const QuizViewer = lazy(() =>
  import('./QuizViewer').then((module) => ({ default: module.QuizViewer })),
);

export function LazyQuizViewer(props: QuizViewerProps) {
  const t = useT();
  return (
    <Suspense fallback={<Spinner label={t('assessments.attempt.modelLoading')} />}>
      <QuizViewer {...props} />
    </Suspense>
  );
}
