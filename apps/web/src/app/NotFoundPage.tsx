import { Link } from 'react-router';

import { buttonClasses } from '../components/ui/buttonStyles';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useT } from '../i18n';

export function NotFoundPage() {
  const t = useT();
  useDocumentTitle(t('notFound.title'));
  return (
    <section className="mx-auto max-w-lg space-y-4 px-4 py-24 text-center">
      <p className="text-5xl font-bold text-brand">404</p>
      <h1 className="text-2xl font-bold tracking-tight">{t('notFound.title')}</h1>
      <p className="text-fg-muted">{t('notFound.description')}</p>
      <Link to="/" className={buttonClasses('primary')}>
        {t('notFound.back')}
      </Link>
    </section>
  );
}
