import { AlertCircleIcon, CheckCircleIcon } from '../../components/icons';
import { useT } from '../../i18n';

export function StatusBadge({ ok }: { ok: boolean }) {
  const t = useT();
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        ok ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
      ].join(' ')}
    >
      {ok ? <CheckCircleIcon width={16} height={16} /> : <AlertCircleIcon width={16} height={16} />}
      {ok ? t('status.ok') : t('status.error')}
    </span>
  );
}
