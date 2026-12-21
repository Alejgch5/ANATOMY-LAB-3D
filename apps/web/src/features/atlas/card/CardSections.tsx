import type { StructureRelation, StructureType } from '@anatomy-lab/api-client';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { type MessageKey, useLocale, useT } from '../../../i18n';
import { atlasPaths } from '../paths';
import { choiceName, localName, type LocalizedText } from '../text';
import { valueText } from './format';
import {
  type CardSection,
  groupRelations,
  type LandmarkLike,
  sectionIsEmpty,
} from '@anatomy-lab/anatomy-domain';

/** Estructura enlazable desde la ficha (relacionada o vecina de la jerarquía). */
export interface StructureRef {
  id: string;
  code: string;
  type: StructureType;
  name: LocalizedText & { la: string };
}

/** Cómo se muestra una estructura enlazada: enlace a su ficha o, en el visor, selección 3D. */
export type StructureRenderer = (structure: StructureRef) => ReactNode;

export type HeadingLevel = 2 | 3 | 4;

export function Heading({
  level,
  className,
  children,
}: {
  level: HeadingLevel;
  className?: string;
  children: ReactNode;
}) {
  const Tag = `h${level}` as const;
  return <Tag className={className}>{children}</Tag>;
}

export function StructureLink({ structure }: { structure: StructureRef }) {
  const locale = useLocale();
  return (
    <Link
      to={atlasPaths.structure(structure.id)}
      className="font-medium text-brand hover:underline"
    >
      {localName(structure.name, locale, structure.code)}
    </Link>
  );
}

function LocalText({ text, className }: { text: LocalizedText; className?: string }) {
  const locale = useLocale();
  return <p className={className}>{localName(text, locale)}</p>;
}

/** Una relación: estructura relacionada, calificador, accidente y nota de contexto. */
export function RelationItem({
  relation,
  render,
  showModality = true,
}: {
  relation: StructureRelation;
  render: StructureRenderer;
  showModality?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const landmark = relation.related_landmark ?? relation.structure_landmark;
  const note = localName(relation.context.note, locale);
  return (
    <li>
      {render(relation.related_structure)}
      {showModality && relation.modality ? (
        <span className="text-fg-muted"> ({choiceName(t, 'modalities', relation.modality)})</span>
      ) : null}
      {landmark ? (
        <span className="text-fg-muted">
          {' · '}
          {t('atlas.card.landmark', { name: localName(landmark.name, locale) })}
        </span>
      ) : null}
      {note ? <span className="block text-xs text-fg-muted">{note}</span> : null}
    </li>
  );
}

function LandmarkItem({ landmark }: { landmark: LandmarkLike }) {
  const t = useT();
  const locale = useLocale();
  const description = 'description' in landmark ? localName(landmark.description, locale) : '';
  return (
    <li>
      <span className="font-medium">{localName(landmark.name, locale)}</span>
      <span className="text-fg-muted"> · {choiceName(t, 'landmarkTypes', landmark.type)}</span>
      {landmark.name.la ? (
        <span className="text-fg-muted italic"> · {landmark.name.la}</span>
      ) : null}
      {description ? <span className="block text-xs text-fg-muted">{description}</span> : null}
    </li>
  );
}

/** Secciones cuyo nombre ya indica el calificador (no se repite «motora» en el territorio motor). */
const MODALITY_IN_TITLE = new Set([
  'motorTerritory',
  'sensoryTerritory',
  'venousDrainage',
  'lymphaticDrainage',
]);

function SectionBody({ section, render }: { section: CardSection; render: StructureRenderer }) {
  const t = useT();
  const locale = useLocale();
  const list = 'space-y-1';
  return (
    <div className="space-y-2 text-sm">
      {section.text ? <LocalText text={section.text} /> : null}
      {section.values.length > 0 ? (
        <p>{section.values.map((value) => valueText(t, value)).join(' · ')}</p>
      ) : null}
      {section.relations.length > 0 || section.structures.length > 0 ? (
        <ul className={list}>
          {section.relations.map((relation) => (
            <RelationItem
              key={relation.id}
              relation={relation}
              render={render}
              showModality={!MODALITY_IN_TITLE.has(section.id)}
            />
          ))}
          {section.structures.map((structure) => (
            <li key={structure.id}>{render(structure)}</li>
          ))}
        </ul>
      ) : null}
      {section.landmarks.length > 0 ? (
        <ul className={list}>
          {section.landmarks.map((landmark) => (
            <LandmarkItem key={landmark.id} landmark={landmark} />
          ))}
        </ul>
      ) : null}
      {section.variants.length > 0 ? (
        <ul className={list}>
          {section.variants.map((variant) => (
            <li key={variant.id}>
              <span className="font-medium">{localName(variant.title, locale)}</span>
              {variant.prevalence_percent ? (
                <span className="text-fg-muted">
                  {' · '}
                  {t('atlas.card.prevalence', { value: variant.prevalence_percent })}
                </span>
              ) : null}
              <span className="block text-fg-muted">{localName(variant.description, locale)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface CardSectionsProps {
  sections: readonly CardSection[];
  render: StructureRenderer;
  level: HeadingLevel;
  /** Ficha compacta (visor): omite las secciones sin datos. */
  hideEmpty?: boolean;
  /** Contenido extra por sección (p. ej., «Resaltar en el modelo» en el visor). */
  actions?: (section: CardSection) => ReactNode;
}

/** Secciones propias del tipo de estructura, con sus títulos. */
export function CardSections({ sections, render, level, hideEmpty, actions }: CardSectionsProps) {
  const t = useT();
  const shown = hideEmpty ? sections.filter((section) => !sectionIsEmpty(section)) : sections;
  return (
    <>
      {shown.map((section) => (
        <section key={section.id} className="space-y-1.5" data-section={section.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Heading level={level} className="text-sm font-semibold">
              {t(`atlas.card.sections.${section.id}` as MessageKey)}
            </Heading>
            {actions?.(section)}
          </div>
          {sectionIsEmpty(section) ? (
            <p className="text-sm text-fg-muted">{t('atlas.card.noData')}</p>
          ) : (
            <SectionBody section={section} render={render} />
          )}
        </section>
      ))}
    </>
  );
}

/** Relaciones que no pertenecen a ninguna sección del tipo, por categoría y tipo. */
export function RelationGroups({
  relations,
  render,
  level,
}: {
  relations: readonly StructureRelation[];
  render: StructureRenderer;
  level: HeadingLevel;
}) {
  const t = useT();
  const locale = useLocale();
  const groups = groupRelations(relations);
  if (groups.length === 0) {
    return <p className="text-sm text-fg-muted">{t('atlas.card.relationsNone')}</p>;
  }
  return (
    <div className="space-y-3 text-sm">
      {groups.map((group) => (
        <div key={group.category} className="space-y-1">
          <Heading
            level={level}
            className="text-xs font-semibold tracking-wide text-fg-muted uppercase"
          >
            {t(`viewer.selection.categories.${group.category}` as MessageKey)}
          </Heading>
          <dl className="space-y-1">
            {group.types.map((item) => (
              <div key={item.type}>
                <dt className="text-fg-muted first-letter:uppercase">
                  {localName(item.label, locale)}
                </dt>
                <dd>
                  <ul className="space-y-0.5">
                    {item.relations.map((relation) => (
                      <RelationItem key={relation.id} relation={relation} render={render} />
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
