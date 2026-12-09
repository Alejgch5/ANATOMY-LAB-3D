import type { ReportCategory } from '@anatomy-lab/api-client';
import { type FormEvent, useId, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { type MessageKey, useT } from '../../../i18n';
import { apiFieldError, describeError } from '../../../utils/errors';
import { useSession } from '../../authentication/hooks';
import { useReportContent } from '../api';

const CATEGORIES: readonly ReportCategory[] = [
  'CONTENT',
  'TERMINOLOGY',
  'RELATIONSHIP',
  'REFERENCE',
  'MODEL_3D',
  'OTHER',
];

/** Máximo que admite el backend (MAX_REPORT_LENGTH). */
const MAX_LENGTH = 2000;

/** Reporte de un error en una estructura publicada (requiere sesión; la API lo exige). */
export function ReportForm({ structureId }: { structureId: string }) {
  const t = useT();
  const ids = { category: useId(), message: useId(), error: useId() };
  const { isAuthenticated } = useSession();
  const location = useLocation();
  const report = useReportContent();
  const [category, setCategory] = useState<ReportCategory>('CONTENT');
  const [message, setMessage] = useState('');

  if (!isAuthenticated) {
    return (
      <p className="text-sm text-fg-muted">
        {t('atlas.report.loginRequired')}{' '}
        <Link
          to={`/login?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
          className="font-semibold text-brand hover:underline"
        >
          {t('atlas.report.login')}
        </Link>
      </p>
    );
  }
  if (report.isSuccess) {
    return <Alert tone="success">{t('atlas.report.sent')}</Alert>;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    report.mutate({ target_type: 'STRUCTURE', target_id: structureId, category, message });
  }

  const fieldError = apiFieldError(report.error, 'message');
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <p className="text-sm text-fg-muted">{t('atlas.report.description')}</p>
      <div className="space-y-1">
        <label htmlFor={ids.category} className="block text-sm font-medium">
          {t('atlas.report.category')}
        </label>
        <select
          id={ids.category}
          value={category}
          onChange={(event) => setCategory(event.target.value as ReportCategory)}
          className="w-full rounded-lg border border-border-strong bg-surface-raised px-2 py-1.5 text-sm"
        >
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(`atlas.report.categories.${value}` as MessageKey)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={ids.message} className="block text-sm font-medium">
          {t('atlas.report.message')}
        </label>
        <textarea
          id={ids.message}
          value={message}
          required
          maxLength={MAX_LENGTH}
          rows={4}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? ids.error : undefined}
          onChange={(event) => setMessage(event.target.value)}
          className="block w-full rounded-lg border border-border-strong bg-surface-raised px-3 py-2 text-sm"
        />
        {fieldError ? (
          <p id={ids.error} className="text-sm text-danger">
            {fieldError}
          </p>
        ) : null}
      </div>
      {report.isError && !fieldError ? (
        <Alert tone="error">{describeError(report.error, t)}</Alert>
      ) : null}
      <Button type="submit" disabled={report.isPending || !message.trim()}>
        {report.isPending ? t('atlas.report.sending') : t('atlas.report.submit')}
      </Button>
    </form>
  );
}
