import { ApiError } from '@anatomy-lab/api-client';
import { Link, useParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { RelatedLearning } from '../learning/components/RelatedLearning';
import {
  useRegions,
  useStructureAssets,
  useStructureCard,
  useStructureRelations,
  useSystems,
} from './api';
import { preferredName } from './card/format';
import { linkToCard } from './card/renderers';
import { ReportForm } from './card/ReportForm';
import { StructureCardView } from './card/StructureCardView';
import { Breadcrumbs } from './components/Breadcrumbs';
import { atlasPaths, viewerPath } from './paths';
import { regionPath } from './regions';
import { localName } from './text';

/** Modelos 3D en los que aparece la estructura: abren el visor con ella seleccionada. */
function ViewIn3d({ id }: { id: string }) {
  const t = useT();
  const assets = useStructureAssets(id);
  if (assets.isPending) return null;
  if (assets.isError || assets.data.length === 0) {
    return <p className="text-sm text-fg-muted">{t('atlas.card.notIn3d')}</p>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {assets.data.map(({ asset }) => (
        <Link key={asset.id} to={viewerPath(asset.id, id)} className={buttonClasses('primary')}>
          {t('atlas.card.viewIn3d')}
          {/* El nombre accesible empieza por el texto visible (WCAG 2.5.3) y nombra el modelo. */}
          <span className="sr-only">: {asset.title}</span>
        </Link>
      ))}
    </div>
  );
}

/** Ficha anatómica completa de una estructura publicada (pantallas 8 y 10). */
export function StructurePage() {
  const { id = '' } = useParams();
  const t = useT();
  const locale = useLocale();
  const card = useStructureCard(id);
  const relations = useStructureRelations(id);
  const systems = useSystems();
  const regions = useRegions();
  const name = card.data ? preferredName(card.data, locale) : '';
  useDocumentTitle(name || t('atlas.card.title'));

  const primaryRegion = card.data?.regions.find((item) => item.is_primary) ?? card.data?.regions[0];
  const path = primaryRegion && regions.data ? regionPath(regions.data, primaryRegion.code) : [];

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10">
      <Breadcrumbs
        items={[
          { label: t('atlas.breadcrumbs.atlas'), to: atlasPaths.home },
          ...path.map((item) => ({
            label: localName(item.name, locale, item.code),
            to: atlasPaths.region(item.code),
          })),
          { label: name || t('atlas.card.title') },
        ]}
      />
      {card.isPending ? <Spinner label={t('atlas.card.loading')} /> : null}
      {card.isError ? (
        <Alert tone="error">
          {card.error instanceof ApiError && card.error.status === 404
            ? t('atlas.card.notFound')
            : `${t('atlas.card.error')} ${describeError(card.error, t)}`}
        </Alert>
      ) : null}
      {card.data ? (
        <>
          <StructureCardView
            card={card.data}
            relations={relations.data}
            relationsStatus={relations.status}
            systems={systems.data}
            regions={regions.data}
            render={linkToCard}
            actions={<ViewIn3d id={id} />}
          />
          <RelatedLearning structureId={card.data.id} />
          <section
            aria-labelledby="report-title"
            className="space-y-3 rounded-xl border border-border p-4"
          >
            <h2 id="report-title" className="text-lg font-semibold">
              {t('atlas.report.title')}
            </h2>
            <ReportForm structureId={id} />
          </section>
        </>
      ) : null}
    </section>
  );
}
