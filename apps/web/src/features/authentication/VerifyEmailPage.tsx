import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { verifyEmail } from './api';
import { AuthCard } from './AuthCard';
import { currentUserQueryKey } from './hooks';

/** Verificar el correo con el enlace recibido (/verify-email?token=...). */
export function VerifyEmailPage() {
  const t = useT();
  useDocumentTitle(t('auth.verify.title'));
  const [params, setParams] = useSearchParams();
  // Como en el restablecimiento, el código no se queda en la dirección (ADR 0028).
  const [token] = useState(() => params.get('token') ?? '');
  useEffect(() => {
    if (params.has('token')) setParams({}, { replace: true });
  }, [params, setParams]);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: verifyEmail,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: currentUserQueryKey }),
  });
  const started = useRef(false);

  useEffect(() => {
    // Una sola petición por enlace, aunque el efecto se ejecute dos veces (StrictMode).
    if (!token || started.current) return;
    started.current = true;
    mutation.mutate(token);
  }, [mutation, token]);

  return (
    <AuthCard
      title={t('auth.verify.title')}
      subtitle=""
      footer={
        // Tras verificar, el botón principal ya lleva al panel: el enlace no se repite.
        mutation.isSuccess ? null : (
          <Link to="/app" className="font-semibold text-brand hover:underline">
            {t('auth.verify.continue')}
          </Link>
        )
      }
    >
      {!token ? <Alert tone="error">{t('auth.verify.missingToken')}</Alert> : null}
      {token && (mutation.isPending || mutation.isIdle) ? (
        <Spinner label={t('auth.verify.checking')} />
      ) : null}
      {mutation.isSuccess ? (
        <div className="space-y-4">
          <Alert tone="success">{t('auth.verify.done')}</Alert>
          <Link to="/app" className={buttonClasses('primary', 'w-full')}>
            {t('auth.verify.continue')}
          </Link>
        </div>
      ) : null}
      {mutation.isError ? <Alert tone="error">{t('auth.verify.failed')}</Alert> : null}
    </AuthCard>
  );
}
