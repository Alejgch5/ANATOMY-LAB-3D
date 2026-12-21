import {
  buildCardModel,
  type CardSection,
  groupRelations,
  type LandmarkLike,
  sectionIsEmpty,
} from '@anatomy-lab/anatomy-domain';
import type {
  AnatomicalRegion,
  AnatomicalSystem,
  HierarchyNeighbour,
  StructureCard,
  StructureRelation,
} from '@anatomy-lab/api-client';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Badge, Notice } from '../../components';
import { localized, type MessageKey, useLocale, useT } from '../../i18n';
import { SPACE, usePalette } from '../../theme';
import { catalogName, choiceName, layerName, preferredName, typeName, valueText } from './text';

/** Estructura enlazable desde la ficha (relacionada o de la jerarquía). */
type StructureRef = Pick<HierarchyNeighbour, 'id' | 'code' | 'name'>;

export interface StructureCardViewProps {
  card: StructureCard;
  relations: readonly StructureRelation[];
  systems?: readonly AnatomicalSystem[];
  regions?: readonly AnatomicalRegion[];
  onOpenStructure: (id: string) => void;
  /** Botones de modelos 3D en los que aparece (los pone la pantalla). */
  models?: ReactNode;
}

const NAME_TYPES = ['synonyms', 'eponyms', 'abbreviations', 'obsolete'] as const;
/** Secciones cuyo título ya dice el calificador (no se repite «motora»). */
const MODALITY_IN_TITLE = new Set([
  'motorTerritory',
  'sensoryTerritory',
  'venousDrainage',
  'lymphaticDrainage',
]);

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <AppText variant="heading">{title}</AppText>
      {children}
    </View>
  );
}

function StructureLink({
  structure,
  onPress,
}: {
  structure: StructureRef;
  onPress: (id: string) => void;
}) {
  const locale = useLocale();
  const palette = usePalette();
  const name = localized(structure.name, locale) || structure.code;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={name}
      onPress={() => onPress(structure.id)}
      hitSlop={8}
    >
      <AppText style={{ color: palette.brand, textDecorationLine: 'underline' }}>{name}</AppText>
    </Pressable>
  );
}

function RelationItem({
  relation,
  onOpen,
  showModality,
}: {
  relation: StructureRelation;
  onOpen: (id: string) => void;
  showModality: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const landmark = relation.related_landmark ?? relation.structure_landmark;
  const note = localized(relation.context.note, locale);
  const details = [
    showModality && relation.modality ? choiceName(t, 'modalities', relation.modality) : '',
    landmark ? t('atlas.card.landmark', { name: localized(landmark.name, locale) }) : '',
  ].filter(Boolean);
  return (
    <View style={styles.item}>
      <StructureLink structure={relation.related_structure} onPress={onOpen} />
      {details.length > 0 ? <AppText variant="muted">{details.join(' · ')}</AppText> : null}
      {note ? <AppText variant="small">{note}</AppText> : null}
    </View>
  );
}

function LandmarkItem({ landmark }: { landmark: LandmarkLike }) {
  const t = useT();
  const locale = useLocale();
  const description = 'description' in landmark ? localized(landmark.description, locale) : '';
  return (
    <View style={styles.item}>
      <AppText>
        {localized(landmark.name, locale)}
        <AppText variant="muted"> · {choiceName(t, 'landmarkTypes', landmark.type)}</AppText>
      </AppText>
      {description ? <AppText variant="small">{description}</AppText> : null}
    </View>
  );
}

function Section({ section, onOpen }: { section: CardSection; onOpen: (id: string) => void }) {
  const t = useT();
  const locale = useLocale();
  return (
    <Block title={t(`atlas.card.sections.${section.id}` as MessageKey)}>
      {section.text ? <AppText>{localized(section.text, locale)}</AppText> : null}
      {section.values.length > 0 ? (
        <AppText>{section.values.map((value) => valueText(t, value)).join(' · ')}</AppText>
      ) : null}
      {section.relations.map((relation) => (
        <RelationItem
          key={relation.id}
          relation={relation}
          onOpen={onOpen}
          showModality={!MODALITY_IN_TITLE.has(section.id)}
        />
      ))}
      {section.structures.map((structure) => (
        <StructureLink key={structure.id} structure={structure} onPress={onOpen} />
      ))}
      {section.landmarks.map((landmark) => (
        <LandmarkItem key={landmark.id} landmark={landmark} />
      ))}
      {section.variants.map((variant) => (
        <View key={variant.id} style={styles.item}>
          <AppText variant="label">{localized(variant.title, locale)}</AppText>
          <AppText variant="muted">{localized(variant.description, locale)}</AppText>
        </View>
      ))}
    </Block>
  );
}

function ReviewNotice({ card }: { card: StructureCard }) {
  const t = useT();
  const locale = useLocale();
  const review = card.academic_review;
  if (review.status === 'NOT_APPLICABLE') return null;
  const date = review.reviewed_at
    ? new Date(review.reviewed_at).toLocaleDateString(locale === 'es' ? 'es-ES' : 'en-GB')
    : '';
  return (
    <Notice
      tone={review.status === 'APPROVED' ? 'success' : 'warning'}
      text={t(`atlas.academicReview.${review.status}` as MessageKey, { date })}
    />
  );
}

/** Ficha anatómica completa, por tipo de estructura (ADR 0022), como en la web. */
export function StructureCardView({
  card,
  relations,
  systems,
  regions,
  onOpenStructure,
  models,
}: StructureCardViewProps) {
  const t = useT();
  const locale = useLocale();
  const model = buildCardModel(card, relations);
  const latin = card.names.la.preferred;
  const terminology = (['es', 'en', 'la'] as const).flatMap((language) =>
    NAME_TYPES.flatMap((kind) => {
      const values = card.names[language][kind];
      return values.length > 0 ? [{ language, kind, values }] : [];
    }),
  );
  const clinical = localized(card.clinical_notes, locale);
  return (
    <View style={styles.card} testID="structure-card">
      <View style={styles.header}>
        <AppText variant="title">{preferredName(card, locale)}</AppText>
        {latin ? (
          <AppText variant="muted" style={styles.latin}>
            {latin}
          </AppText>
        ) : null}
        <AppText variant="muted">
          {[typeName(t, card.type), card.layer ? layerName(t, card.layer) : '']
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        {card.is_fictitious ? <Badge label={t('common.fictitiousBadge')} tone="warning" /> : null}
      </View>
      {card.is_fictitious ? <Notice tone="warning" text={t('common.fictitious')} /> : null}
      <ReviewNotice card={card} />
      {models}
      {model.facts.map((fact) => (
        <AppText key={fact.id}>
          <AppText variant="label">{t(`atlas.card.facts.${fact.id}`)}: </AppText>
          {valueText(t, fact.value)}
        </AppText>
      ))}
      {localized(card.description, locale) ? (
        <Block title={t('atlas.card.description')}>
          <AppText>{localized(card.description, locale)}</AppText>
        </Block>
      ) : null}
      {localized(card.function, locale) ? (
        <Block title={t('atlas.card.function')}>
          <AppText>{localized(card.function, locale)}</AppText>
        </Block>
      ) : null}
      {model.sections
        .filter((section) => !sectionIsEmpty(section))
        .map((section) => (
          <Section key={section.id} section={section} onOpen={onOpenStructure} />
        ))}
      {clinical && !model.clinicalInSection ? (
        <Block title={t('atlas.card.clinical')}>
          <AppText>{clinical}</AppText>
        </Block>
      ) : null}
      {model.remaining.length > 0 ? (
        <Block title={t('atlas.card.relations')}>
          {groupRelations(model.remaining).flatMap((group) =>
            group.types.map((type) => (
              <View key={type.type} style={styles.group}>
                <AppText variant="label">{localized(type.label, locale)}</AppText>
                {type.relations.map((relation) => (
                  <RelationItem
                    key={relation.id}
                    relation={relation}
                    onOpen={onOpenStructure}
                    showModality
                  />
                ))}
              </View>
            )),
          )}
        </Block>
      ) : null}
      {model.parents.length > 0 || model.children.length > 0 ? (
        <Block title={t('atlas.card.hierarchy')}>
          {model.parents.length > 0 ? (
            <View style={styles.group}>
              <AppText variant="label">{t('atlas.card.partOf')}</AppText>
              {model.parents.map((parent) => (
                <StructureLink key={parent.id} structure={parent} onPress={onOpenStructure} />
              ))}
            </View>
          ) : null}
          {model.children.length > 0 ? (
            <View style={styles.group}>
              <AppText variant="label">{t('atlas.card.parts')}</AppText>
              {model.children.map((child) => (
                <StructureLink key={child.id} structure={child} onPress={onOpenStructure} />
              ))}
            </View>
          ) : null}
        </Block>
      ) : null}
      <Block title={t('structure.classification')}>
        <AppText>
          <AppText variant="label">{t('atlas.card.systems')}: </AppText>
          {card.systems.map((item) => catalogName(systems, item.code, locale)).join(', ') || '—'}
        </AppText>
        <AppText>
          <AppText variant="label">{t('atlas.card.regions')}: </AppText>
          {card.regions.map((item) => catalogName(regions, item.code, locale)).join(', ') || '—'}
        </AppText>
      </Block>
      <Block title={t('atlas.card.terminology')}>
        {(['es', 'en', 'la'] as const).map((language) =>
          card.names[language].preferred ? (
            <AppText key={language}>
              <AppText variant="label">{t(`atlas.card.names.${language}`)}: </AppText>
              {card.names[language].preferred}
            </AppText>
          ) : null,
        )}
        {terminology.map((row) => (
          <AppText key={`${row.language}-${row.kind}`} variant="muted">
            {t(`atlas.card.nameTypes.${row.kind}`)} ({t(`atlas.card.names.${row.language}`)}):{' '}
            {row.values.join(', ')}
          </AppText>
        ))}
        {card.external_ids.length > 0 ? (
          <AppText variant="muted">
            {t('atlas.card.externalIds')}:{' '}
            {card.external_ids
              .map((item) => `${choiceName(t, 'externalIds', item.system)} ${item.value}`)
              .join(' · ')}
          </AppText>
        ) : null}
      </Block>
      <Block title={t('structure.sources')}>
        {card.citations.length === 0 ? (
          <AppText variant="muted">{t('structure.noSources')}</AppText>
        ) : (
          card.citations.map((citation, index) => (
            <AppText key={`${citation.source.id}-${index}`} variant="muted">
              {citation.source.citation}
              {citation.locator ? ` (${citation.locator})` : ''}
            </AppText>
          ))
        )}
      </Block>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACE.lg },
  header: { gap: SPACE.xs },
  latin: { fontStyle: 'italic' },
  block: { gap: SPACE.sm },
  group: { gap: SPACE.xs },
  item: { gap: 2 },
});
