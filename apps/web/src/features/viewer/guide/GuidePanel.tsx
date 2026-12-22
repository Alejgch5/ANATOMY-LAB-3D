import { Link, useLocation } from 'react-router';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { buttonClasses } from '../../../components/ui/buttonStyles';
import { Spinner } from '../../../components/ui/Spinner';
import { useLocale, useT } from '../../../i18n';
import { describeError } from '../../../utils/errors';
import { FictitiousBadge } from '../../atlas/components/FictitiousBadge';
import { localName } from '../../atlas/text';
import { LessonImage } from '../../learning/components/LessonImage';
import { guidePath, learningPaths } from '../../learning/paths';
import { paragraphs } from '../../learning/text';
import type { Guide } from './useGuide';

function Names({ label, names }: { label: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <div className="space-y-1 text-sm">
      <p className="font-medium">{label}</p>
      <ul className="list-disc pl-5">
        {names.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </div>
  );
}

/** Pestaña «Guía» del visor: el paso actual de una lección, recorrido o disección. */
export function GuidePanel({ guide, assetId }: { guide: Guide; assetId: string }) {
  const t = useT();
  const locale = useLocale();
  // Tras iniciar sesión se vuelve a la guía, en el mismo paso.
  const { pathname, search } = useLocation();
  const { item } = guide;

  if (guide.error) {
    return (
      <Alert tone="error">
        {t('learning.guide.loadError')} {describeError(guide.error, t)}
      </Alert>
    );
  }
  if (!item || guide.isPending) return <Spinner label={t('learning.guide.loading')} />;
  if (guide.otherModel) {
    return (
      <div className="space-y-3 text-sm">
        <Alert tone="info">{t('learning.guide.otherModel')}</Alert>
        {item.asset ? (
          <Link
            to={guidePath(item.asset.id, item.kind, item.slug)}
            className={buttonClasses('primary')}
          >
            {t('learning.guide.openModel')}
          </Link>
        ) : null}
      </div>
    );
  }

  const step = item.steps[guide.step];
  if (!step) return null;
  const heading =
    localName(step.title, locale) || (step.structure ? localName(step.structure.name, locale) : '');
  const last = guide.step === guide.total - 1;
  const names = (refs: typeof step.remove) =>
    (refs ?? []).map((ref) => localName(ref.name, locale));

  return (
    <section aria-label={t('learning.guide.label')} className="space-y-4">
      <header className="space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-brand">
          {t(`learning.kinds.${item.kind}`)}
          {item.is_fictitious ? <FictitiousBadge /> : null}
        </p>
        <h2 className="text-base leading-snug font-semibold">{localName(item.title, locale)}</h2>
        <p className="text-xs text-fg-muted">
          {t('learning.guide.stepOf', { step: guide.step + 1, total: guide.total })}
        </p>
        <div
          role="progressbar"
          aria-label={t('learning.guide.stepOf', { step: guide.step + 1, total: guide.total })}
          aria-valuemin={1}
          aria-valuemax={guide.total}
          aria-valuenow={guide.step + 1}
          className="h-1.5 overflow-hidden rounded bg-surface-muted"
        >
          <div
            className="h-full bg-brand"
            style={{ width: `${((guide.step + 1) / guide.total) * 100}%` }}
          />
        </div>
      </header>

      <article className="space-y-3">
        <h3 className="font-semibold">{heading}</h3>
        {paragraphs(localName(step.body, locale)).map((paragraph) => (
          <p key={paragraph} className="text-sm">
            {paragraph}
          </p>
        ))}
        <Names label={t('learning.activity.removedInStep')} names={names(step.remove)} />
        <Names label={t('learning.activity.identifyInStep')} names={names(step.identify)} />
        {step.image ? <LessonImage image={step.image} /> : null}
        {guide.missing.length > 0 ? <Alert tone="info">{t('learning.guide.missing')}</Alert> : null}
      </article>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={guide.step === 0}
          onClick={() => guide.goTo(guide.step - 1)}
        >
          {t('learning.guide.previous')}
        </Button>
        {last ? (
          guide.canSave ? (
            <Button disabled={guide.completed || guide.completing} onClick={guide.complete}>
              {guide.completed ? t('learning.guide.finished') : t('learning.guide.finish')}
            </Button>
          ) : null
        ) : (
          <Button onClick={() => guide.goTo(guide.step + 1)}>{t('learning.guide.next')}</Button>
        )}
      </div>
      {guide.canSave ? null : (
        <p className="text-xs">
          <Link
            to={`/login?next=${encodeURIComponent(`${pathname}${search}`)}`}
            className="font-semibold text-brand hover:underline"
          >
            {t('learning.guide.signIn')}
          </Link>
        </p>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-xs">
        <button type="button" onClick={guide.reapply} className="text-brand hover:underline">
          {t('learning.guide.reapply')}
        </button>
        <Link
          to={learningPaths.activity(item.kind, item.slug)}
          className="text-brand hover:underline"
        >
          {t('learning.guide.overview')}
        </Link>
        <Link to={`/viewer/${assetId}`} className="text-brand hover:underline">
          {t('learning.guide.exit')}
        </Link>
      </div>
    </section>
  );
}
