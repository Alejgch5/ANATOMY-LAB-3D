import { Link, useParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useRegionAssets, useRegions } from './api';
import { Breadcrumbs } from './components/Breadcrumbs';
import { FictitiousBadge } from './components/FictitiousBadge';
import { StructureList } from './components/StructureList';
import { atlasPaths, viewerPath } from './paths';
import { regionPath, subregions } from './regions';
import { localName } from './text';

function RegionModels({ code }: { code: string }) {
  const t = useT();
  const assets = useRegionAssets(code);
  return (
    <section aria-labelledby="region-models" className="space-y-3">
      <h2 id="region-models" className="text-xl font-semibold">
        {t('atlas.region.models')}
      </h2>
      {assets.isPending ? <Spinner label={t('common.loading')} /> : null}
      {assets.isError ? <Alert tone="error">{describeError(assets.error, t)}</Alert> : null}
      {assets.data?.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('atlas.region.noModels')}</p>
      ) : null}
      <ul className="grid gap-3 md:grid-cols-2">
        {assets.data?.map((asset) => (
          <li
            key={asset.id}
            className="flex flex-col gap-3 rounded-xl border border-border bg-surface-raised p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{asset.title}</h3>
              {asset.is_fictitious ? <FictitiousBadge /> : null}
            </div>
            <p className="text-xs text-fg-muted">
              {asset.provenance.license} · {asset.provenance.attribution}
            </p>
            <Link to={viewerPath(asset.id)} className={buttonClasses('primary', 'self-start')}>
              {t('atlas.region.openModel')}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Explorador por regiones (pantalla 7): subregiones, modelos 3D y estructuras. */
export function RegionPage() {
  const { code = '' } = useParams();
  const t = useT();
  const locale = useLocale();
  const regions = useRegions();
  const path = regions.data ? regionPath(regions.data, code) : [];
  const region = path.at(-1);
  const name = region ? localName(region.name, locale, code) : code;
  useDocumentTitle(name || t('atlas.nav'));
  const children = regions.data ? subregions(regions.data, code) : [];

  return (
    <section className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10">
      <Breadcrumbs
        items={[
          { label: t('atlas.breadcrumbs.atlas'), to: atlasPaths.home },
          { label: t('atlas.breadcrumbs.regions'), to: `${atlasPaths.home}#atlas-regions` },
          ...path.map((item) => ({
            label: localName(item.name, locale, item.code),
            to: atlasPaths.region(item.code),
          })),
        ]}
      />
      {regions.isPending ? <Spinner label={t('common.loading')} /> : null}
      {regions.isError ? (
        <Alert tone="error">
          {t('atlas.home.loadError')} {describeError(regions.error, t)}
        </Alert>
      ) : null}
      {regions.isSuccess && !region ? (
        <Alert tone="error">{t('atlas.region.notFound')}</Alert>
      ) : null}
      {region ? (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
            {localName(region.description, locale) ? (
              <p className="max-w-3xl text-fg-muted">{localName(region.description, locale)}</p>
            ) : null}
          </header>
          {children.length > 0 ? (
            <section aria-labelledby="region-children" className="space-y-2">
              <h2 id="region-children" className="text-xl font-semibold">
                {t('atlas.region.subregions')}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {children.map((child) => (
                  <li key={child.code}>
                    <Link
                      to={atlasPaths.region(child.code)}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-raised px-3 py-1 text-sm hover:border-brand"
                    >
                      {localName(child.name, locale, child.code)}
                      <span className="text-xs text-fg-muted">{child.total_structure_count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <RegionModels code={code} />
          <StructureList title={t('atlas.region.structures')} filters={{ region: code }} />
        </>
      ) : null}
    </section>
  );
}
