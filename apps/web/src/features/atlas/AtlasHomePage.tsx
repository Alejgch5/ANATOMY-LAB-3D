import type { AnatomicalSystem } from '@anatomy-lab/api-client';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useRegions, useSystems } from './api';
import { GlobalSearch } from './GlobalSearch';
import { atlasPaths } from './paths';
import { type RegionNode, regionTree } from './regions';
import { localName } from './text';

function Count({ count }: { count: number }) {
  const t = useT();
  return (
    <span className="text-xs text-fg-muted">
      {count > 0 ? t('atlas.home.published', { count }) : t('atlas.home.noContent')}
    </span>
  );
}

function SystemCard({ system }: { system: AnatomicalSystem }) {
  const locale = useLocale();
  const name = localName(system.name, locale, system.code);
  const description = localName(system.description, locale);
  const body = (
    <>
      <span className="block font-semibold">{name}</span>
      {description ? <span className="block text-sm text-fg-muted">{description}</span> : null}
      <Count count={system.structure_count} />
    </>
  );
  // Sin contenido publicado no hay enlace: la categoría existe, pero no hay nada que explorar.
  return system.structure_count > 0 ? (
    <Link
      to={atlasPaths.system(system.code)}
      className="block h-full space-y-1 rounded-xl border border-border bg-surface-raised p-4 transition-colors hover:border-brand"
    >
      {body}
    </Link>
  ) : (
    <div className="h-full space-y-1 rounded-xl border border-dashed border-border p-4 opacity-75">
      {body}
    </div>
  );
}

function RegionBranch({ node }: { node: RegionNode }) {
  const locale = useLocale();
  const { region } = node;
  const name = localName(region.name, locale, region.code);
  return (
    <li className="space-y-1">
      <div className="flex flex-wrap items-baseline gap-x-2">
        {region.total_structure_count > 0 ? (
          <Link
            to={atlasPaths.region(region.code)}
            className="font-medium text-brand hover:underline"
          >
            {name}
          </Link>
        ) : (
          <span className="font-medium text-fg-muted">{name}</span>
        )}
        <Count count={region.total_structure_count} />
      </div>
      {node.children.length > 0 ? (
        <ul className="space-y-1 border-l border-border pl-4">
          {node.children.map((child) => (
            <RegionBranch key={child.region.code} node={child} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Inicio del atlas: buscador y exploradores por sistemas y por regiones (pantallas 6 y 7). */
export function AtlasHomePage() {
  const t = useT();
  useDocumentTitle(t('atlas.home.title'));
  const systems = useSystems();
  const regions = useRegions();

  return (
    <section className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight">{t('atlas.home.title')}</h1>
        <p className="max-w-3xl text-fg-muted">{t('atlas.home.description')}</p>
        <GlobalSearch className="max-w-xl" />
      </header>

      <p className="max-w-3xl text-sm text-fg-muted">{t('atlas.home.coverage')}</p>

      <section aria-labelledby="atlas-systems" className="space-y-4">
        <h2 id="atlas-systems" className="text-xl font-semibold">
          {t('atlas.home.systems')}
        </h2>
        {systems.isPending ? <Spinner label={t('common.loading')} /> : null}
        {systems.isError ? (
          <Alert tone="error">
            {t('atlas.home.loadError')} {describeError(systems.error, t)}
          </Alert>
        ) : null}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {systems.data?.map((system) => (
            <li key={system.code}>
              <SystemCard system={system} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="atlas-regions" className="space-y-4">
        <h2 id="atlas-regions" className="text-xl font-semibold">
          {t('atlas.home.regions')}
        </h2>
        {regions.isPending ? <Spinner label={t('common.loading')} /> : null}
        {regions.isError ? (
          <Alert tone="error">
            {t('atlas.home.loadError')} {describeError(regions.error, t)}
          </Alert>
        ) : null}
        {regions.data ? (
          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {regionTree(regions.data).map((node) => (
              <RegionBranch key={node.region.code} node={node} />
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="atlas-models" className="space-y-3">
        <h2 id="atlas-models" className="text-xl font-semibold">
          {t('atlas.home.models')}
        </h2>
        <p className="text-fg-muted">{t('atlas.home.modelsDescription')}</p>
        <Link to="/viewer" className={buttonClasses('secondary')}>
          {t('atlas.home.openModels')}
        </Link>
      </section>
    </section>
  );
}
