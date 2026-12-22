import { Link } from 'react-router';

import { useT } from '../../../i18n';
import { billingPaths } from '../paths';

/** Marca de lo que es del plan Plus (actividades complementarias y casos ampliados). */
export function PlusBadge() {
  const t = useT();
  return (
    <span className="rounded-full border border-brand/50 bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand-strong">
      {t('billing.plusBadge')}
    </span>
  );
}

/**
 * Aviso de contenido o función Plus. El servidor ya no entrega lo bloqueado: aquí solo se
 * explica y se enlaza con los planes (ADR 0048).
 */
export function PlusLocked({ message }: { message: string }) {
  const t = useT();
  return (
    <section
      aria-label={t('billing.locked.title')}
      className="space-y-2 rounded-2xl border border-brand/40 bg-brand/5 p-5"
    >
      <p className="font-semibold">{t('billing.locked.title')}</p>
      <p className="text-sm text-fg-muted">{message}</p>
      <Link to={billingPaths.plans} className="text-sm font-semibold text-brand hover:underline">
        {t('billing.locked.seePlans')}
      </Link>
    </section>
  );
}
