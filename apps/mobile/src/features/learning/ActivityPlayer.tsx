/**
 * Reproductor de una lección, recorrido o disección (ADR 0030 en la web; ADR 0041 y 0043 en
 * la app): el visor aplica la escena de cada paso y el avance se guarda en la cola de
 * sincronización, con o sin conexión.
 */
import { paragraphs } from '@anatomy-lab/anatomy-domain';
import type { LearningItemDetail, LessonImage } from '@anatomy-lab/api-client';
import type { BridgeEvent } from '@anatomy-lab/viewer-bridge/protocol';
import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Badge, Button, Notice } from '../../components';
import { localized, useLocale, useT } from '../../i18n';
import { absoluteAssetUrl } from '../../services/config';
import { appConfig } from '../../services/appConfig';
import { recordProgress } from '../../services/sync';
import { useSessionStore } from '../../stores/session';
import { useSyncStore } from '../../stores/sync';
import { RADIUS, SPACE, usePalette } from '../../theme';
import { trace } from '../../diagnostics';
import { ModelViewer, type ViewerApi } from '../viewer/ModelViewer';
import type { GuideKind } from './api';

function StepImage({ image }: { image: LessonImage }) {
  const t = useT();
  const locale = useLocale();
  const [failed, setFailed] = useState(false);
  const url = image.files.find((file) => file.url)?.url ?? null;
  const alt = localized(image.alt_text, locale);
  const caption = localized(image.caption, locale);
  return (
    <View style={styles.figure}>
      {url && !failed ? (
        <Image
          source={{ uri: absoluteAssetUrl(appConfig(), url) }}
          accessibilityLabel={alt}
          resizeMode="contain"
          onError={() => setFailed(true)}
          style={styles.image}
          testID="step-image"
        />
      ) : (
        <AppText variant="small">{t('learning.imageOffline', { alt })}</AppText>
      )}
      {caption ? <AppText variant="small">{caption}</AppText> : null}
      <AppText variant="small">
        {image.attribution.license} · {image.attribution.attribution}
      </AppText>
    </View>
  );
}

function Names({ label, names }: { label: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <View style={styles.names}>
      <AppText variant="label">{label}</AppText>
      {names.map((name) => (
        <AppText key={name}>• {name}</AppText>
      ))}
    </View>
  );
}

export interface ActivityPlayerProps {
  item: LearningItemDetail;
  /** Paso en el que empezar (el de la dirección, el guardado o el primero). */
  initialStep: number;
  completedBefore: boolean;
  /** Cada paso que se muestra (la pantalla lo lleva a la dirección, como la web con ?paso=). */
  onStepChange?: (step: number) => void;
}

export function ActivityPlayer({
  item,
  initialStep,
  completedBefore,
  onStepChange,
}: ActivityPlayerProps) {
  const t = useT();
  const locale = useLocale();
  const palette = usePalette();
  const signedIn = useSessionStore((state) => state.user !== null);
  const offline = useSessionStore((state) => state.status === 'offline');
  const pending = useSyncStore((state) => state.pending);
  const total = item.steps.length;
  const [step, setStep] = useState(() => Math.min(Math.max(initialStep, 0), total - 1));
  const [completed, setCompleted] = useState(completedBefore);
  const [missing, setMissing] = useState<{ step: number; ids: string[] }>({ step, ids: [] });
  const viewer = useRef<ViewerApi | null>(null);
  const current = item.steps[step];
  const kind = item.kind as GuideKind;

  const applyStep = (index: number) => {
    const scene = item.steps[index]?.scene;
    if (scene) viewer.current?.send({ type: 'applyScene', scene });
  };

  // Cada paso que se muestra se aplica en el modelo y cuenta como visto (una vez por paso).
  useEffect(() => {
    trace(`reproductor montado en el paso ${step + 1} de ${total}`);
    return () => trace('reproductor desmontado');
    // Solo al montarse (con su paso inicial).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const key = `${item.kind}:${item.slug}:${item.version}#${step}`;
    if (shown.current === key) return;
    shown.current = key;
    applyStep(step);
    recordProgress({ type: 'STEP', kind, slug: item.slug, version: item.version, position: step });
    onStepChange?.(step);
    // applyStep y onStepChange solo usan el paso y la actividad, que ya están en la clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, kind, step]);

  const onEvent = (event: BridgeEvent) => {
    if (event.type === 'scene') setMissing({ step, ids: event.missing });
  };

  const finish = () => {
    recordProgress({ type: 'COMPLETE', kind, slug: item.slug, version: item.version });
    setCompleted(true);
  };

  if (!current) return null;
  const heading =
    localized(current.title, locale) ||
    (current.structure ? localized(current.structure.name, locale) : '');
  const names = (refs: typeof current.remove) =>
    (refs ?? []).map((ref) => localized(ref.name, locale));
  const last = step === total - 1;
  const stepLabel = t('learning.step', { current: step + 1, total });

  return (
    <View style={[styles.screen, { backgroundColor: palette.surface }]} testID="activity-player">
      {item.asset ? (
        <View style={styles.viewer}>
          <ModelViewer
            assetId={item.asset.id}
            onEvent={onEvent}
            onLoaded={(api) => {
              viewer.current = api;
              applyStep(step);
            }}
          />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={styles.panel}>
        <View style={styles.badges}>
          <Badge label={t(`learning.kinds.${item.kind}`)} />
          {item.is_fictitious ? <Badge label={t('common.fictitiousBadge')} tone="warning" /> : null}
        </View>
        <AppText variant="title">{localized(item.title, locale)}</AppText>
        <AppText variant="small">{stepLabel}</AppText>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={stepLabel}
          accessibilityValue={{ min: 1, max: total, now: step + 1 }}
          style={[styles.track, { backgroundColor: palette.surfaceMuted }]}
        >
          <View
            style={[
              styles.fill,
              { backgroundColor: palette.brand, width: `${((step + 1) / total) * 100}%` },
            ]}
          />
        </View>
        {item.asset ? null : <Notice tone="info" text={t('learning.noModel')} />}

        <AppText variant="heading" testID="step-heading">
          {heading}
        </AppText>
        {paragraphs(localized(current.body, locale)).map((paragraph) => (
          <AppText key={paragraph}>{paragraph}</AppText>
        ))}
        <Names label={t('learning.removedInStep')} names={names(current.remove)} />
        <Names label={t('learning.identifyInStep')} names={names(current.identify)} />
        {current.image ? <StepImage image={current.image} /> : null}
        {missing.step === step && missing.ids.length > 0 ? (
          <Notice tone="info" text={t('learning.missing')} />
        ) : null}

        <View style={styles.actions}>
          <Button
            label={t('learning.previous')}
            variant="secondary"
            disabled={step === 0}
            onPress={() => setStep(step - 1)}
            testID="step-previous"
          />
          {last ? (
            signedIn ? (
              <Button
                label={t('learning.finish')}
                disabled={completed}
                onPress={finish}
                testID="activity-finish"
              />
            ) : null
          ) : (
            <Button
              label={t('learning.next')}
              onPress={() => setStep(step + 1)}
              testID="step-next"
            />
          )}
        </View>
        {completed && last ? <Notice tone="success" text={t('learning.completed')} /> : null}
        {signedIn ? null : <Notice tone="info" text={t('learning.signIn')} />}
        {offline ? <Notice tone="warning" text={t('learning.offlineSaved')} /> : null}
        {pending > 0 ? (
          <AppText variant="small" testID="pending-sync">
            {t('learning.pendingSync', { count: pending })}
          </AppText>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  viewer: { height: '45%' },
  panel: { padding: SPACE.lg, gap: SPACE.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  track: { height: 6, borderRadius: RADIUS.sm, overflow: 'hidden' },
  fill: { height: '100%' },
  names: { gap: SPACE.xs },
  figure: { gap: SPACE.xs },
  image: { width: '100%', aspectRatio: 4 / 3, borderRadius: RADIUS.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
});
