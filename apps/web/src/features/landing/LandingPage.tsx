import { Link } from 'react-router';

import { buttonClasses } from '../../components/ui/buttonStyles';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT, type MessageKey } from '../../i18n';
import { useSession } from '../authentication/hooks';
import { StructureNetwork } from './StructureNetwork';
import { STATIC_EDITION } from '../../static-edition/flag';

const PILLARS: { title: MessageKey; text: MessageKey }[] = [
  { title: 'landing.pillars.atlasTitle', text: 'landing.pillars.atlasText' },
  { title: 'landing.pillars.relationsTitle', text: 'landing.pillars.relationsText' },
  { title: 'landing.pillars.assessmentTitle', text: 'landing.pillars.assessmentText' },
  { title: 'landing.pillars.classroomTitle', text: 'landing.pillars.classroomText' },
];

export function LandingPage() {
  const t = useT();
  useDocumentTitle();
  const { isAuthenticated } = useSession();

  return (
    <>
      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
        <div className="space-y-6">
          <span className="inline-flex rounded-full border border-border px-3 py-1 text-xs font-medium text-fg-muted">
            {t('app.devBadge')}
          </span>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{t('landing.title')}</h1>
          <p className="text-lg font-semibold text-brand">{t('app.tagline')}</p>
          <p className="max-w-prose text-fg-muted">{t('landing.description')}</p>
          <div className="flex flex-wrap gap-3">
            {STATIC_EDITION ? (
              <Link to="/viewer" className={buttonClasses('primary')}>
                {t('staticEdition.ctaViewer')}
              </Link>
            ) : isAuthenticated ? (
              <Link to="/app" className={buttonClasses('primary')}>
                {t('landing.ctaDashboard')}
              </Link>
            ) : (
              <>
                <Link to="/register" className={buttonClasses('primary')}>
                  {t('landing.ctaRegister')}
                </Link>
                <Link to="/login" className={buttonClasses('secondary')}>
                  {t('landing.ctaLogin')}
                </Link>
              </>
            )}
            <Link to="/atlas" className={buttonClasses('secondary')}>
              {t('landing.ctaAtlas')}
            </Link>
          </div>
        </div>
        <StructureNetwork className="mx-auto w-full max-w-md" />
      </section>

      <section className="border-t border-border bg-surface-muted">
        <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-14">
          <div className="max-w-3xl space-y-2">
            <h2 className="text-2xl font-bold tracking-tight">{t('landing.buildingTitle')}</h2>
            <p className="text-sm text-fg-muted">{t('landing.buildingNotice')}</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((pillar) => (
              <li
                key={pillar.title}
                className="rounded-xl border border-border bg-surface-raised p-5"
              >
                <h3 className="font-semibold">{t(pillar.title)}</h3>
                <p className="mt-2 text-sm text-fg-muted">{t(pillar.text)}</p>
              </li>
            ))}
          </ul>
          <p className="max-w-3xl text-sm text-fg-muted">{t('landing.principle')}</p>
        </div>
      </section>
    </>
  );
}
