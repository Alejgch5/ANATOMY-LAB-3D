import { lazy, Suspense } from 'react';

import { Spinner } from '../../components/ui/Spinner';
import { useT } from '../../i18n';

// El visor (Three.js, React Three Fiber y Drei) se descarga solo al abrirlo.
const ViewerPage = lazy(() =>
  import('./ViewerPage').then((module) => ({ default: module.ViewerPage })),
);

export function LazyViewerPage() {
  const t = useT();
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-2xl px-4 py-12">
          <Spinner label={t('common.loading')} />
        </div>
      }
    >
      <ViewerPage />
    </Suspense>
  );
}
