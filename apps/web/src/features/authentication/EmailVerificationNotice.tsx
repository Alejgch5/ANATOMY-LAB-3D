import { ApiError } from '@anatomy-lab/api-client';
import { useMutation } from '@tanstack/react-query';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { resendVerification } from './api';
import { useCurrentUser } from './hooks';

/**
 * Aviso para quien aún no ha verificado su correo, con el botón para reenviar el enlace. Si el
 * servidor exige la verificación (registro abierto), explica qué queda limitado hasta entonces.
 */
export function EmailVerificationNotice() {
  const t = useT();
  const user = useCurrentUser().data;
  const mutation = useMutation({ mutationFn: resendVerification });
  if (!user || user.email_verified) return null;
  const already = mutation.error instanceof ApiError && mutation.error.status === 409;
  return (
    <Alert tone={mutation.isSuccess || already ? 'success' : 'info'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {mutation.isSuccess
            ? t('auth.verification.sent')
            : already
              ? t('auth.verification.already')
              : user.email_verification_required
                ? t('auth.verification.required')
                : t('auth.verification.pending')}
        </span>
        {mutation.isSuccess || already ? null : (
          <Button
            variant="secondary"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? t('auth.verification.resending') : t('auth.verification.resend')}
          </Button>
        )}
      </div>
      {mutation.isError && !already ? (
        <p className="mt-2 text-sm">{describeError(mutation.error, t)}</p>
      ) : null}
    </Alert>
  );
}
