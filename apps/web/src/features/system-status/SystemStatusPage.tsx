import type { HealthCheck } from '@anatomy-lab/api-client';

import { RefreshIcon } from '../../components/icons';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import { useHealth } from './api';
import { StatusBadge } from './StatusBadge';

function CheckRow({ label, check }: { label: string; check?: HealthCheck }) {
  const t = useT();
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex items-center gap-3">
        {check ? (
          <span className="text-xs text-fg-muted tabular-nums">
            {t('status.latency', { ms: check.latency_ms.toFixed(1) })}
          </span>
        ) : null}
        <StatusBadge ok={check ? check.status === 'ok' : true} />
      </span>
    </li>
  );
}

export function SystemStatusPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('status.title'));
  const health = useHealth({ refetchInterval: 30_000 });

  return (
    <section className="mx-auto w-full max-w-2xl space-y-6 px-4 py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('status.title')}</h1>
          <p className="text-sm text-fg-muted">{t('status.description')}</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void health.refetch()}
          disabled={health.isFetching}
        >
          <RefreshIcon width={16} height={16} className={health.isFetching ? 'animate-spin' : ''} />
          {t('status.refresh')}
        </Button>
      </header>

      {health.isPending ? <Spinner label={t('status.checking')} /> : null}

      {health.isError ? (
        <Alert tone="error">
          <p className="font-semibold">{t('status.unreachable')}</p>
          <p>{describeError(health.error, t)}</p>
        </Alert>
      ) : null}

      {health.data ? (
        <div className="space-y-4">
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface-raised">
            <CheckRow label={t('status.api')} />
            <CheckRow label={t('status.database')} check={health.data.checks.database} />
            <CheckRow label={t('status.cache')} check={health.data.checks.cache} />
          </ul>
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-fg-muted">{t('status.version')}</dt>
              <dd className="font-medium">{health.data.version}</dd>
            </div>
            <div>
              <dt className="text-fg-muted">{t('status.lastCheck')}</dt>
              <dd className="font-medium">{formatDateTime(locale, health.data.timestamp)}</dd>
            </div>
          </dl>
        </div>
      ) : null}
    </section>
  );
}
