import { Link } from 'react-router';

import { useT } from '../../i18n';
import { useHealth } from './api';

/** Indicador compacto del estado del sistema (pie de página). */
export function StatusIndicator() {
  const t = useT();
  const health = useHealth();
  const ok = health.data?.status === 'ok';
  const state = health.isPending ? t('status.checking') : ok ? t('status.ok') : t('status.error');

  return (
    <Link
      to="/status"
      className="inline-flex items-center gap-2 text-fg-muted hover:text-fg"
      aria-label={t('status.footerLabel', { state })}
    >
      <span
        aria-hidden="true"
        className={[
          'size-2 rounded-full',
          health.isPending ? 'bg-fg-muted' : ok ? 'bg-success' : 'bg-danger',
        ].join(' ')}
      />
      {t('nav.status')}
    </Link>
  );
}
