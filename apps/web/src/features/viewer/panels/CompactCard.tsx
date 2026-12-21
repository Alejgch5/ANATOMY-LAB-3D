import { buildCardModel, type SectionId } from '@anatomy-lab/anatomy-domain';
import type { AnatomyViewer, RelatedItem } from '@anatomy-lab/viewer-core';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';

import { type MessageKey, useLocale, useT } from '../../../i18n';
import { useStructureCard, useStructureRelations } from '../../atlas/api';
import { Bibliography } from '../../atlas/card/Bibliography';
import {
  CardSections,
  Heading,
  RelationGroups,
  type StructureRef,
  type StructureRenderer,
} from '../../atlas/card/CardSections';
import { valueText } from '../../atlas/card/format';
import { atlasPaths } from '../../atlas/paths';
import { localName } from '../../atlas/text';
import { CheckboxField, PanelSection, SmallButton } from './controls';

/** Qué relaciones se resaltan en el modelo: todas o las de una sección de la ficha. */
type Highlight = { kind: 'all' } | { kind: 'section'; id: SectionId } | null;

/** Estructura enlazada desde la ficha: si está en el modelo, se selecciona en 3D. */
function ViewerStructure({
  structure,
  viewer,
}: {
  structure: StructureRef;
  viewer: AnatomyViewer;
}) {
  const t = useT();
  const locale = useLocale();
  const name = localName(structure.name, locale, structure.code);
  if (viewer.registry.has(structure.id)) {
    return (
      <button
        type="button"
        onClick={() => viewer.select(structure.id)}
        title={t('viewer.selection.selectInModel')}
        className="text-left font-medium text-brand hover:underline"
      >
        {name}
      </button>
    );
  }
  return (
    <>
      <Link
        to={atlasPaths.structure(structure.id)}
        className="font-medium text-brand hover:underline"
      >
        {name}
      </Link>{' '}
      <span className="text-xs text-fg-muted">({t('viewer.selection.notInModel')})</span>
    </>
  );
}

/**
 * Ficha compacta del panel derecho (diseño del visor): descripción, secciones del tipo con
 * datos, función, aplicación clínica, relaciones y bibliografía, enlazada con el modelo.
 */
export function CompactCard({
  viewer,
  structureId,
}: {
  viewer: AnatomyViewer;
  structureId: string;
}) {
  const t = useT();
  const locale = useLocale();
  const card = useStructureCard(structureId);
  const relations = useStructureRelations(structureId);
  const [highlight, setHighlight] = useState<Highlight>(null);
  const model = useMemo(
    () => (card.data ? buildCardModel(card.data, relations.data ?? []) : null),
    [card.data, relations.data],
  );

  const highlighted = useMemo((): RelatedItem[] | null => {
    if (!highlight || !relations.data) return null;
    const source =
      highlight.kind === 'all'
        ? relations.data
        : (model?.sections.find((section) => section.id === highlight.id)?.relations ?? []);
    return source.map((item) => ({
      structureId: item.related_structure.id,
      category: item.category,
    }));
  }, [highlight, model, relations.data]);

  useEffect(() => {
    if (highlighted) viewer.showRelations(structureId, highlighted);
    else viewer.clearRelations();
  }, [highlighted, structureId, viewer]);

  useEffect(() => () => viewer.clearRelations(), [viewer]);

  const render: StructureRenderer = (structure) => (
    <ViewerStructure structure={structure} viewer={viewer} />
  );
  const all = relations.data ?? [];
  const present = all.filter((item) => viewer.registry.has(item.related_structure.id)).length;

  if (card.isPending) {
    return <p className="text-sm text-fg-muted">{t('viewer.selection.cardLoading')}</p>;
  }
  if (card.isError || !model || !card.data) {
    return <p className="text-sm text-danger">{t('viewer.selection.cardError')}</p>;
  }
  const description = localName(card.data.description, locale);
  const functionText = localName(card.data.function, locale);
  const clinical = localName(card.data.clinical_notes, locale);

  return (
    <div className="space-y-4">
      {model.facts.length > 0 ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {model.facts.map((fact) => (
            <div key={fact.id} className="contents">
              <dt className="text-fg-muted">{t(`atlas.card.facts.${fact.id}`)}</dt>
              <dd>{valueText(t, fact.value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {description ? (
        <p className="text-sm">
          <span className="sr-only">{t('atlas.card.description')}: </span>
          {description}
        </p>
      ) : null}
      <Link
        to={atlasPaths.structure(structureId)}
        className="inline-block text-sm font-semibold text-brand hover:underline"
      >
        {t('atlas.card.openFull')}
      </Link>

      <PanelSection title={t('viewer.selection.card')}>
        <CardSections
          sections={model.sections}
          render={render}
          level={4}
          hideEmpty
          actions={(section) => {
            const present = section.relations.some((item) =>
              viewer.registry.has(item.related_structure.id),
            );
            if (!present) return null;
            const active = highlight?.kind === 'section' && highlight.id === section.id;
            const title = t(`atlas.card.sections.${section.id}` as MessageKey);
            return (
              <SmallButton
                aria-pressed={active}
                aria-label={t('viewer.selection.highlightSection', { section: title })}
                onClick={() => setHighlight(active ? null : { kind: 'section', id: section.id })}
                className={active ? 'border-brand bg-brand/10' : undefined}
              >
                {t('viewer.selection.highlight')}
              </SmallButton>
            );
          }}
        />
        {functionText ? (
          <section className="space-y-1">
            <Heading level={4} className="text-sm font-semibold">
              {t('atlas.card.function')}
            </Heading>
            <p className="text-sm">{functionText}</p>
          </section>
        ) : null}
        {clinical && !model.clinicalInSection ? (
          <section className="space-y-1">
            <Heading level={4} className="text-sm font-semibold">
              {t('atlas.card.clinical')}
            </Heading>
            <p className="text-sm">{clinical}</p>
          </section>
        ) : null}
      </PanelSection>

      <PanelSection title={t('viewer.selection.relations')}>
        {relations.isPending ? (
          <p className="text-sm text-fg-muted">{t('viewer.selection.relationsLoading')}</p>
        ) : null}
        {relations.isError ? (
          <p className="text-sm text-danger">{t('viewer.selection.relationsError')}</p>
        ) : null}
        {relations.isSuccess && all.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('viewer.selection.relationsNone')}</p>
        ) : null}
        {all.length > 0 ? (
          <>
            <CheckboxField
              label={`${t('viewer.selection.showRelations')} (${t('viewer.selection.inModel', { count: present })})`}
              checked={highlight?.kind === 'all'}
              onChecked={(checked) => setHighlight(checked ? { kind: 'all' } : null)}
            />
            <RelationGroups relations={model.remaining} render={render} level={4} />
          </>
        ) : null}
      </PanelSection>

      <PanelSection title={t('atlas.card.bibliography')}>
        <Bibliography citations={card.data.citations} />
      </PanelSection>
    </div>
  );
}
