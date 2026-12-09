import { useParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useSystems } from './api';
import { Breadcrumbs } from './components/Breadcrumbs';
import { StructureList } from './components/StructureList';
import { atlasPaths } from './paths';
import { localName } from './text';

/** Explorador por sistemas (pantalla 6): estructuras publicadas de un sistema. */
export function SystemPage() {
  const { code = '' } = useParams();
  const t = useT();
  const locale = useLocale();
  const systems = useSystems();
  const system = systems.data?.find((item) => item.code === code);
  const name = system ? localName(system.name, locale, code) : code;
  useDocumentTitle(name || t('atlas.nav'));

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10">
      <Breadcrumbs
        items={[
          { label: t('atlas.breadcrumbs.atlas'), to: atlasPaths.home },
          { label: t('atlas.breadcrumbs.systems'), to: `${atlasPaths.home}#atlas-systems` },
          { label: name },
        ]}
      />
      {systems.isPending ? <Spinner label={t('common.loading')} /> : null}
      {systems.isError ? (
        <Alert tone="error">
          {t('atlas.home.loadError')} {describeError(systems.error, t)}
        </Alert>
      ) : null}
      {systems.isSuccess && !system ? (
        <Alert tone="error">{t('atlas.system.notFound')}</Alert>
      ) : null}
      {system ? (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
            {localName(system.description, locale) ? (
              <p className="max-w-3xl text-fg-muted">{localName(system.description, locale)}</p>
            ) : null}
          </header>
          <StructureList title={t('atlas.system.structures')} filters={{ system: code }} />
        </>
      ) : null}
    </section>
  );
}
