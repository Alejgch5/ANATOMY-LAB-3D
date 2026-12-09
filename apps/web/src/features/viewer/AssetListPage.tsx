import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useAssets } from './api';
import { formatBytes } from './text';

/** Modelos 3D publicados (procedencia y licencia aprobadas). Público. */
export function AssetListPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('viewer.list.title'));
  const assets = useAssets();

  return (
    <section className="mx-auto w-full max-w-4xl space-y-6 px-4 py-12">
      <header className="space-y-2">
        <p className="text-sm font-medium text-brand">{t('viewer.nav')}</p>
        <h1 className="text-3xl font-bold tracking-tight">{t('viewer.list.title')}</h1>
        <p className="text-fg-muted">{t('viewer.list.description')}</p>
      </header>
      {assets.isPending ? <Spinner label={t('common.loading')} /> : null}
      {assets.isError ? (
        <Alert tone="error">
          {t('viewer.list.loadError')} {describeError(assets.error, t)}
        </Alert>
      ) : null}
      {assets.data?.length === 0 ? (
        <div className="space-y-2">
          <Alert>{t('viewer.list.empty')}</Alert>
          {import.meta.env.DEV ? (
            <p className="text-sm text-fg-muted">{t('viewer.list.devHint')}</p>
          ) : null}
        </div>
      ) : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {assets.data?.map((asset) => {
          const size = asset.files.reduce((total, file) => total + (file.size_bytes ?? 0), 0);
          return (
            <li
              key={asset.id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-surface-raised p-5"
            >
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">{asset.title}</h2>
                {asset.is_fictitious ? (
                  <p className="rounded bg-warning/15 px-2 py-1 text-xs font-semibold text-warning">
                    {t('viewer.fictitious')}
                  </p>
                ) : null}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-fg-muted">{t('viewer.list.levels')}</dt>
                <dd>{[...new Set(asset.files.map((file) => file.lod))].join(', ') || '—'}</dd>
                <dt className="text-fg-muted">{t('viewer.list.size')}</dt>
                <dd>{formatBytes(size || null, locale)}</dd>
                <dt className="text-fg-muted">{t('viewer.list.license')}</dt>
                <dd>{asset.provenance.license}</dd>
                <dt className="text-fg-muted">{t('viewer.list.attribution')}</dt>
                <dd>{asset.provenance.attribution}</dd>
              </dl>
              <Link
                to={`/viewer/${asset.id}`}
                className={buttonClasses('primary', 'mt-auto self-start')}
              >
                {t('viewer.list.open')}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
