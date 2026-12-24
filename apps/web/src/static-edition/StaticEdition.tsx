/** Avisos y páginas propios de la edición estática, la web sin servidor (ADR 0056). */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { Alert } from '../components/ui/Alert';
import { buttonClasses } from '../components/ui/buttonStyles';
import { Spinner } from '../components/ui/Spinner';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useLocale, useT } from '../i18n';
import { formatDate, formatNumber } from '../utils/format';
import type { ExportIndex } from './data';

/** Franja bajo la cabecera: qué funciona y qué no. */
export function StaticEditionNotice() {
  const t = useT();
  return (
    <div role="note" className="border-b border-border bg-surface-muted">
      <p className="mx-auto w-full max-w-6xl px-4 py-2 text-sm text-fg-muted">
        {t('staticEdition.banner')}
      </p>
    </div>
  );
}

/** En el pie, en lugar del estado del servidor. */
export function StaticEditionBadge() {
  const t = useT();
  return (
    <Link to="/status" className="inline-flex items-center gap-2 text-fg-muted hover:text-fg">
      <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
      {t('staticEdition.badge')}
    </Link>
  );
}

/** Lo que necesita el servidor: cuentas, progreso, cursos, evaluaciones y pagos. */
export function StaticEditionUnavailablePage() {
  const t = useT();
  useDocumentTitle(t('staticEdition.unavailable.title'));
  return (
    <section className="mx-auto max-w-xl space-y-4 px-4 py-24 text-center">
      <h1 className="text-2xl font-bold tracking-tight">{t('staticEdition.unavailable.title')}</h1>
      <p className="text-fg-muted">{t('staticEdition.unavailable.description')}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/atlas" className={buttonClasses('primary')}>
          {t('staticEdition.unavailable.atlas')}
        </Link>
        <Link to="/viewer" className={buttonClasses('secondary')}>
          {t('staticEdition.ctaViewer')}
        </Link>
      </div>
    </section>
  );
}

async function fetchExportIndex(): Promise<ExportIndex> {
  const response = await fetch(new URL('datos/indice.json', document.baseURI));
  if (!response.ok) {
    throw new Error(`indice.json: ${response.status}`);
  }
  return (await response.json()) as ExportIndex;
}

/** /status sin servidor: de cuándo es la copia de los datos y qué contiene. */
export function StaticEditionStatusPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('staticEdition.badge'));
  const index = useQuery({
    queryKey: ['static-edition', 'index'],
    queryFn: fetchExportIndex,
    staleTime: Infinity,
  });
  const counts = index.data?.counts;
  return (
    <section className="mx-auto max-w-3xl space-y-4 px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">{t('staticEdition.badge')}</h1>
      <p className="text-fg-muted">{t('staticEdition.status.description')}</p>
      {index.isPending ? <Spinner label={t('staticEdition.status.loading')} /> : null}
      {index.isError ? <Alert tone="error">{t('staticEdition.status.error')}</Alert> : null}
      {index.data && counts ? (
        <div className="space-y-2">
          <p>
            {t('staticEdition.status.exportedOn', {
              // Mediodía local: una fecha sola se leería en UTC y podría cambiar de día.
              date: formatDate(locale, `${index.data.exported_on}T12:00:00`),
            })}
          </p>
          <p>
            {t('staticEdition.status.counts', {
              structures: formatNumber(locale, counts.structures ?? 0),
              terms: formatNumber(locale, counts.terms ?? 0),
              models: formatNumber(locale, counts.manifests ?? 0),
              activities: formatNumber(locale, counts.activities ?? 0),
            })}
          </p>
        </div>
      ) : null}
      <Alert tone="info">{t('staticEdition.status.needsServer')}</Alert>
    </section>
  );
}
