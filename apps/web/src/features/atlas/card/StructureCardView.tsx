import type {
  AnatomicalRegion,
  AnatomicalSystem,
  StructureCard,
  StructureRelation,
} from '@anatomy-lab/api-client';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { useLocale, useT } from '../../../i18n';
import { AcademicReviewNotice } from '../components/AcademicReviewNotice';
import { atlasPaths } from '../paths';
import { catalogName, choiceName, layerName, localName, typeName } from '../text';
import { Bibliography } from './Bibliography';
import { CardSections, Heading, RelationGroups, type StructureRenderer } from './CardSections';
import { preferredName, valueText } from './format';
import { buildCardModel } from '@anatomy-lab/anatomy-domain';

const NAME_TYPES = ['synonyms', 'eponyms', 'abbreviations', 'obsolete'] as const;

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <Heading level={2} className="text-lg font-semibold">
        {title}
      </Heading>
      {children}
    </section>
  );
}

function Terminology({ card }: { card: StructureCard }) {
  const t = useT();
  const rows = (['es', 'en', 'la'] as const).flatMap((language) =>
    NAME_TYPES.flatMap((kind) => {
      const values = card.names[language][kind];
      return values.length > 0 ? [{ language, kind, values }] : [];
    }),
  );
  if (rows.length === 0 && card.external_ids.length === 0) return null;
  return (
    <Block title={t('atlas.card.terminology')}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map((row) => (
          <div key={`${row.language}-${row.kind}`} className="contents">
            <dt className="text-fg-muted">
              {t(`atlas.card.nameTypes.${row.kind}`)} ({t(`atlas.card.names.${row.language}`)})
            </dt>
            <dd className={row.language === 'la' ? 'italic' : undefined}>
              {row.values.join(', ')}
            </dd>
          </div>
        ))}
        {card.external_ids.length > 0 ? (
          <div className="contents">
            <dt className="text-fg-muted">{t('atlas.card.externalIds')}</dt>
            <dd>
              {card.external_ids
                .map((item) => `${choiceName(t, 'externalIds', item.system)} ${item.value}`)
                .join(' · ')}
            </dd>
          </div>
        ) : null}
      </dl>
    </Block>
  );
}

interface StructureCardViewProps {
  card: StructureCard;
  relations: StructureRelation[] | undefined;
  relationsStatus: 'pending' | 'error' | 'success';
  systems: AnatomicalSystem[] | undefined;
  regions: AnatomicalRegion[] | undefined;
  render: StructureRenderer;
  /** Acciones bajo el título (p. ej., «Ver en el modelo 3D»). */
  actions?: ReactNode;
}

/** Ficha anatómica completa (pantalla 8): datos generales, secciones del tipo y referencias. */
export function StructureCardView({
  card,
  relations,
  relationsStatus,
  systems,
  regions,
  render,
  actions,
}: StructureCardViewProps) {
  const t = useT();
  const locale = useLocale();
  const model = buildCardModel(card, relations ?? []);
  const name = preferredName(card, locale);
  const latin = card.names.la.preferred;
  const otherName = locale === 'es' ? card.names.en.preferred : card.names.es.preferred;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(
    new Date(card.published_at),
  );
  const description = localName(card.description, locale);
  const functionText = localName(card.function, locale);
  const clinical = localName(card.clinical_notes, locale);
  // Relaciones de contenido real todavía sin aprobar en la revisión académica (ADR 0032).
  const reviewable = (relations ?? []).filter(
    (relation) => relation.academic_review.status !== 'NOT_APPLICABLE',
  );
  const unreviewed = reviewable.filter(
    (relation) => relation.academic_review.status !== 'APPROVED',
  ).length;

  const facts: [string, ReactNode][] = [
    [t('atlas.card.type'), typeName(t, card.type)],
    [t('atlas.card.layer'), layerName(t, card.layer)],
    ...model.facts.map((fact): [string, ReactNode] => [
      t(`atlas.card.facts.${fact.id}`),
      valueText(t, fact.value),
    ]),
    [
      t('atlas.card.systems'),
      card.systems.map((item, index) => (
        <span key={item.code}>
          {index > 0 ? ', ' : null}
          <Link to={atlasPaths.system(item.code)} className="text-brand hover:underline">
            {catalogName(systems, item.code, locale)}
          </Link>
        </span>
      )),
    ],
    [
      t('atlas.card.regions'),
      card.regions.map((item, index) => (
        <span key={item.code}>
          {index > 0 ? ', ' : null}
          <Link to={atlasPaths.region(item.code)} className="text-brand hover:underline">
            {catalogName(regions, item.code, locale)}
          </Link>
        </span>
      )),
    ],
    [t('atlas.card.code'), `${card.code} · ${t('atlas.card.version', { version: card.version })}`],
  ];

  return (
    <article className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-medium text-brand">{t('atlas.card.title')}</p>
        <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
        <p className="text-sm text-fg-muted">
          {otherName ? <span lang={locale === 'es' ? 'en' : 'es'}>{otherName}</span> : null}
          {otherName && latin ? <span aria-hidden="true"> · </span> : null}
          {latin ? (
            <span lang="la" className="italic">
              {latin}
            </span>
          ) : null}
        </p>
        {card.is_fictitious ? (
          <p className="rounded bg-warning/15 px-2 py-1 text-sm font-semibold text-warning">
            {t('atlas.fictitious')}
          </p>
        ) : null}
        <AcademicReviewNotice review={card.academic_review} />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-fg-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-fg-muted">{t('atlas.card.published', { date })}</p>
        {actions}
      </header>

      {description ? (
        <Block title={t('atlas.card.description')}>
          <p className="text-sm">{description}</p>
        </Block>
      ) : null}

      <section className="space-y-4 rounded-xl border border-border bg-surface-raised p-4">
        <p className="text-xs text-fg-muted">{t('atlas.card.proposal')}</p>
        {unreviewed > 0 ? (
          <p className="text-xs text-fg-muted">
            {t('atlas.academicReview.relations', {
              count: unreviewed,
              total: reviewable.length,
            })}
          </p>
        ) : null}
        {relationsStatus === 'pending' ? (
          <p className="text-sm text-fg-muted">{t('atlas.card.relationsLoading')}</p>
        ) : null}
        {relationsStatus === 'error' ? (
          <p className="text-sm text-danger">{t('atlas.card.relationsError')}</p>
        ) : null}
        <div className="grid gap-5 md:grid-cols-2">
          <CardSections sections={model.sections} render={render} level={2} />
        </div>
      </section>

      <Block title={t('atlas.card.function')}>
        <p className="text-sm">{functionText || t('atlas.card.noData')}</p>
      </Block>
      {model.clinicalInSection ? null : (
        <Block title={t('atlas.card.clinical')}>
          <p className="text-sm">{clinical || t('atlas.card.noData')}</p>
        </Block>
      )}

      {relationsStatus === 'success' ? (
        <Block title={t('atlas.card.relations')}>
          <RelationGroups relations={model.remaining} render={render} level={3} />
        </Block>
      ) : null}

      {model.parents.length > 0 || model.children.length > 0 ? (
        <Block title={t('atlas.card.hierarchy')}>
          <dl className="space-y-2 text-sm">
            {(
              [
                ['partOf', model.parents],
                ['parts', model.children],
              ] as const
            ).map(([key, items]) =>
              items.length > 0 ? (
                <div key={key}>
                  <dt className="text-fg-muted">{t(`atlas.card.${key}`)}</dt>
                  <dd>
                    <ul className="space-y-0.5">
                      {items.map((item) => (
                        <li key={item.id}>
                          {render(item)}
                          <span className="text-fg-muted">
                            {' · '}
                            {choiceName(t, 'hierarchy', item.hierarchy_type)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
        </Block>
      ) : null}

      <Terminology card={card} />

      <Block title={t('atlas.card.bibliography')}>
        <Bibliography citations={card.citations} />
      </Block>
    </article>
  );
}
