import {
  ApiError,
  type LearningCitation,
  type LearningItemDetail,
  type StructureCitation,
} from '@anatomy-lab/api-client';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { Bibliography } from '../atlas/card/Bibliography';
import { Breadcrumbs } from '../atlas/components/Breadcrumbs';
import { AcademicReviewNotice } from '../atlas/components/AcademicReviewNotice';
import { FictitiousBadge } from '../atlas/components/FictitiousBadge';
import { atlasPaths } from '../atlas/paths';
import { localName } from '../atlas/text';
import { useStartAttempt } from '../assessments/api';
import { assessmentPaths } from '../assessments/paths';
import { useSession } from '../authentication/hooks';
import { PlusBadge, PlusLocked } from '../billing/components/PlusLock';
import { useActivityProgress, useLearningItem, useProgressActions } from './api';
import { LessonImage } from './components/LessonImage';
import { ProgressStatus } from './components/ProgressStatus';
import { guidePath, kindFromSegment, learningPaths } from './paths';
import { paragraphs } from './text';

/** Las citas de una actividad tienen la misma fuente que las de la ficha. */
function asCitations(citations: readonly LearningCitation[]): StructureCitation[] {
  return citations.map(({ locator, ...source }) => ({
    source,
    scope: '',
    locator,
    landmark_id: null,
    variant_id: null,
  }));
}

function StructureLinks({
  structures,
}: {
  structures: { id: string; name: { es: string; en: string } }[];
}) {
  const locale = useLocale();
  return (
    <ul className="flex flex-wrap gap-2">
      {structures.map((structure) => (
        <li key={structure.id}>
          <Link
            to={atlasPaths.structure(structure.id)}
            className="rounded-full border border-border px-2.5 py-1 text-xs font-medium hover:border-brand hover:text-brand"
          >
            {localName(structure.name, locale)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Actividad del plan Plus vista sin el plan (ADR 0048): el servidor solo entrega la muestra
 * (título, resumen, nivel y estructuras clave, cuyas fichas son gratuitas).
 */
function LockedActivity({ data }: { data: LearningItemDetail }) {
  const t = useT();
  const locale = useLocale();
  const title = localName(data.title, locale);
  return (
    <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10">
      <Breadcrumbs
        items={[{ label: t('learning.activity.back'), to: learningPaths.home }, { label: title }]}
      />
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-brand">{t(`learning.kinds.${data.kind}`)}</span>
          <span className="text-fg-muted">{t(`learning.levels.${data.level}`)}</span>
          <span className="text-fg-muted">
            {t('learning.minutes', { count: data.estimated_minutes })}
          </span>
          {data.is_fictitious ? <FictitiousBadge /> : null}
          <PlusBadge />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-fg-muted">{localName(data.summary, locale)}</p>
      </header>
      <PlusLocked message={t('billing.locked.activity')} />
      {data.structures.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{t('billing.locked.keyStructures')}</h2>
          <StructureLinks structures={data.structures} />
        </section>
      ) : null}
    </article>
  );
}

/**
 * Caso clínico (/learning/cases/:slug): la presentación y cuántas preguntas tiene. Las
 * preguntas, con su respuesta y su explicación, se resuelven en el laboratorio de evaluación
 * (ADR 0040); aquí no se muestran para no adelantar las respuestas.
 */
function CaseActivity({ data }: { data: LearningItemDetail }) {
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAuthenticated } = useSession();
  const start = useStartAttempt();
  const title = localName(data.title, locale);

  function solve() {
    start.mutate(
      { case: data.slug },
      { onSuccess: (attempt) => void navigate(assessmentPaths.attempt(attempt.id)) },
    );
  }

  return (
    <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10">
      <Breadcrumbs
        items={[{ label: t('learning.activity.back'), to: learningPaths.home }, { label: title }]}
      />
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-brand">{t(`learning.kinds.${data.kind}`)}</span>
          <span className="text-fg-muted">{t(`learning.levels.${data.level}`)}</span>
          <span className="text-fg-muted">
            {t('learning.minutes', { count: data.estimated_minutes })}
          </span>
          {data.is_fictitious ? <FictitiousBadge /> : null}
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-fg-muted">{localName(data.summary, locale)}</p>
        <AcademicReviewNotice review={data.academic_review} />
      </header>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">{t('learning.case.presentation')}</h2>
        {paragraphs(localName(data.presentation, locale)).map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </section>

      {data.structures.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">{t('learning.activity.structures')}</h2>
          <StructureLinks structures={data.structures} />
        </section>
      ) : null}

      <section className="space-y-3 rounded-xl border border-border p-4">
        <h2 className="text-xl font-semibold">{t('learning.case.questions')}</h2>
        <p className="text-sm">
          {t('learning.questions', { count: data.questions.length })} ·{' '}
          {t('learning.case.solveHint')}
        </p>
        {isAuthenticated ? (
          <Button disabled={start.isPending} onClick={solve}>
            {start.isPending ? t('learning.case.solving') : t('learning.case.solve')}
          </Button>
        ) : (
          <Link
            to={`/login?next=${encodeURIComponent(pathname)}`}
            className="text-sm font-semibold text-brand hover:underline"
          >
            {t('learning.case.signIn')}
          </Link>
        )}
        {start.isError ? <Alert tone="error">{describeError(start.error, t)}</Alert> : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">{t('learning.activity.sources')}</h2>
        <Bibliography citations={asCitations(data.citations)} />
      </section>
    </article>
  );
}

/**
 * Página de una actividad (/learning/:tipo/:slug): se puede leer entera sin 3D (accesible y
 * sin WebGL) y lleva al visor, donde la guía muestra la escena de cada paso.
 */
export function ActivityPage() {
  const t = useT();
  const locale = useLocale();
  const { pathname } = useLocation();
  const { kind: segment, slug = '' } = useParams();
  const kind = kindFromSegment(segment);
  const item = useLearningItem(kind, slug);
  const { isAuthenticated } = useSession();
  const progress = useActivityProgress(kind, slug).data;
  const actions = useProgressActions(kind ?? 'LESSON', slug);
  const data = item.data;
  useDocumentTitle(data ? localName(data.title, locale) : t('learning.home.title'));

  if (!kind || (item.isError && item.error instanceof ApiError && item.error.status === 404)) {
    return (
      <section className="mx-auto w-full max-w-3xl space-y-4 px-4 py-12">
        <Alert tone="error">{t('learning.activity.notFound')}</Alert>
        <Link to={learningPaths.home} className="text-sm font-semibold text-brand hover:underline">
          {t('learning.activity.back')}
        </Link>
      </section>
    );
  }
  if (item.isError) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-12">
        <Alert tone="error">
          {t('learning.activity.loadError')} {describeError(item.error, t)}
        </Alert>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-12">
        <Spinner label={t('common.loading')} />
      </section>
    );
  }

  if (data.locked) return <LockedActivity data={data} />;
  if (data.kind === 'CASE') return <CaseActivity data={data} />;

  const title = localName(data.title, locale);
  const inProgress = progress?.status === 'IN_PROGRESS';
  const resumeStep = inProgress ? progress.position : 0;
  const objectives = data.objectives
    ? data.objectives[locale].length > 0
      ? data.objectives[locale]
      : data.objectives.es
    : [];

  return (
    <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10">
      <Breadcrumbs
        items={[{ label: t('learning.activity.back'), to: learningPaths.home }, { label: title }]}
      />
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-brand">{t(`learning.kinds.${data.kind}`)}</span>
          <span className="text-fg-muted">{t(`learning.levels.${data.level}`)}</span>
          <span className="text-fg-muted">
            {t('learning.minutes', { count: data.estimated_minutes })}
          </span>
          {data.is_fictitious ? <FictitiousBadge /> : null}
          <ProgressStatus progress={progress} />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-fg-muted">{localName(data.summary, locale)}</p>
        <AcademicReviewNotice review={data.academic_review} />
        {data.region ? (
          <p className="text-sm">
            {t('learning.activity.region')}:{' '}
            <Link
              to={atlasPaths.region(data.region.code)}
              className="text-brand underline underline-offset-2 hover:no-underline"
            >
              {localName(data.region.name, locale)}
            </Link>
          </p>
        ) : null}
        {progress?.outdated ? <Alert tone="info">{t('learning.activity.outdated')}</Alert> : null}
        <div className="flex flex-wrap gap-2">
          {data.asset ? (
            <Link
              to={guidePath(data.asset.id, data.kind, data.slug, resumeStep)}
              className={buttonClasses('primary')}
            >
              {inProgress
                ? t('learning.activity.resume', { step: resumeStep + 1 })
                : t('learning.activity.start')}
            </Link>
          ) : (
            <p className="text-sm text-fg-muted">{t('learning.activity.noModel')}</p>
          )}
          {isAuthenticated ? (
            progress?.status === 'COMPLETED' ? (
              <Button
                variant="secondary"
                disabled={actions.restart.isPending}
                onClick={() => actions.restart.mutate()}
              >
                {t('learning.activity.restart')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={actions.complete.isPending}
                onClick={() => actions.complete.mutate()}
              >
                {t('learning.activity.complete')}
              </Button>
            )
          ) : (
            <Link
              to={`/login?next=${encodeURIComponent(pathname)}`}
              className="self-center text-sm font-semibold text-brand hover:underline"
            >
              {t('learning.activity.signIn')}
            </Link>
          )}
        </div>
      </header>

      {objectives.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">{t('learning.activity.objectives')}</h2>
          <ul className="list-disc space-y-1 pl-5">
            {objectives.map((objective) => (
              <li key={objective}>{objective}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.structures.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">{t('learning.activity.structures')}</h2>
          <StructureLinks structures={data.structures} />
        </section>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">{t('learning.activity.steps')}</h2>
        <ol className="space-y-6">
          {data.steps.map((step, index) => {
            const heading =
              localName(step.title, locale) ||
              (step.structure ? localName(step.structure.name, locale) : '');
            return (
              <li
                key={`${index}-${heading}`}
                className="space-y-3 rounded-xl border border-border p-4"
              >
                <h3 className="text-lg font-semibold">
                  <span className="text-fg-muted">{index + 1}. </span>
                  {heading}
                </h3>
                {paragraphs(localName(step.body, locale)).map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {step.remove && step.remove.length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{t('learning.activity.removedInStep')}</p>
                    <StructureLinks structures={step.remove} />
                  </div>
                ) : null}
                {step.identify && step.identify.length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{t('learning.activity.identifyInStep')}</p>
                    <StructureLinks structures={step.identify} />
                  </div>
                ) : null}
                {step.image ? <LessonImage image={step.image} /> : null}
                {data.asset && step.scene ? (
                  <Link
                    to={guidePath(data.asset.id, data.kind, data.slug, index)}
                    className="inline-block text-sm font-semibold text-brand hover:underline"
                  >
                    {t('learning.activity.openStep')}
                    <span className="sr-only">: {heading}</span>
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">{t('learning.activity.sources')}</h2>
        <Bibliography citations={asCitations(data.citations)} />
      </section>
    </article>
  );
}
