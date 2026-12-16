import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { TextField } from '../../components/ui/TextField';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { apiFieldError, describeError } from '../../utils/errors';
import { PASSWORD_MIN_LENGTH } from '../../utils/validation';
import { confirmPasswordReset } from './api';
import { AuthCard } from './AuthCard';

/** Elegir una contraseña nueva con el enlace del correo (/reset-password?token=...). */
export function ResetPasswordPage() {
  const t = useT();
  useDocumentTitle(t('auth.reset.title'));
  const [params, setParams] = useSearchParams();
  // El código se guarda en el estado y se quita de la dirección: así no queda en el
  // historial del navegador ni viaja en la cabecera Referer de las peticiones (ADR 0028).
  const [token] = useState(() => params.get('token') ?? '');
  useEffect(() => {
    if (params.has('token')) setParams({}, { replace: true });
  }, [params, setParams]);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const mutation = useMutation({
    mutationFn: () => confirmPasswordReset(token, password),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: typeof errors = {};
    if (password.length < PASSWORD_MIN_LENGTH) {
      next.password = t('auth.validation.passwordLength', { min: PASSWORD_MIN_LENGTH });
    }
    if (confirm !== password) next.confirm = t('auth.validation.passwordMismatch');
    setErrors(next);
    if (next.password || next.confirm) return;
    mutation.mutate();
  }

  const tokenError = apiFieldError(mutation.error, 'token');
  const footer = (
    <Link to="/forgot-password" className="font-semibold text-brand hover:underline">
      {t('auth.reset.requestAgain')}
    </Link>
  );

  if (!token) {
    return (
      <AuthCard title={t('auth.reset.title')} subtitle={t('auth.reset.subtitle')} footer={footer}>
        <Alert tone="error">{t('auth.reset.missingToken')}</Alert>
      </AuthCard>
    );
  }
  if (mutation.isSuccess) {
    return (
      <AuthCard title={t('auth.reset.title')} subtitle={t('auth.reset.subtitle')} footer={footer}>
        <div className="space-y-4">
          <Alert tone="success">{t('auth.reset.done')}</Alert>
          <Link to="/login" className={buttonClasses('primary', 'w-full')}>
            {t('auth.reset.signIn')}
          </Link>
        </div>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t('auth.reset.title')} subtitle={t('auth.reset.subtitle')} footer={footer}>
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {tokenError ? <Alert tone="error">{tokenError}</Alert> : null}
        {mutation.isError && !tokenError && !apiFieldError(mutation.error, 'password') ? (
          <Alert tone="error">{describeError(mutation.error, t)}</Alert>
        ) : null}
        <TextField
          label={t('auth.fields.password')}
          type="password"
          name="password"
          autoComplete="new-password"
          hint={t('auth.register.passwordHint', { min: PASSWORD_MIN_LENGTH })}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setErrors((current) => ({ ...current, password: undefined }));
          }}
          error={errors.password ?? apiFieldError(mutation.error, 'password')}
        />
        <TextField
          label={t('auth.fields.passwordConfirm')}
          type="password"
          name="passwordConfirm"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => {
            setConfirm(event.target.value);
            setErrors((current) => ({ ...current, confirm: undefined }));
          }}
          error={errors.confirm}
        />
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? t('auth.reset.submitting') : t('auth.reset.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
