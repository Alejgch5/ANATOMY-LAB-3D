import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { apiFieldError, describeError } from '../../utils/errors';
import {
  hasErrors,
  validateLogin,
  type FieldErrors,
  type LoginValues,
} from '../../utils/validation';
import { AuthCard } from './AuthCard';
import { useLogin } from './hooks';

export function LoginPage() {
  const t = useT();
  useDocumentTitle(t('auth.login.title'));
  const loginMutation = useLogin();
  const [values, setValues] = useState<LoginValues>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<keyof LoginValues>>({});

  function update(field: keyof LoginValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    // El error del servidor corresponde a los datos ya enviados: deja de ser válido.
    if (loginMutation.isError) {
      loginMutation.reset();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors = validateLogin(values, t);
    setErrors(validationErrors);
    if (hasErrors(validationErrors)) {
      return;
    }
    // Al establecerse la sesión, RedirectIfAuthenticated lleva al destino (?next=).
    loginMutation.mutate({ email: values.email.trim(), password: values.password });
  }

  const apiError = loginMutation.error;

  return (
    <AuthCard
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <>
          {t('auth.login.noAccount')}{' '}
          <Link to="/register" className="font-semibold text-brand hover:underline">
            {t('auth.login.createAccount')}
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {apiError ? <Alert tone="error">{describeError(apiError, t)}</Alert> : null}
        <TextField
          label={t('auth.fields.email')}
          type="email"
          name="email"
          autoComplete="email"
          value={values.email}
          onChange={(event) => update('email', event.target.value)}
          error={errors.email ?? apiFieldError(apiError, 'email')}
        />
        <TextField
          label={t('auth.fields.password')}
          type="password"
          name="password"
          autoComplete="current-password"
          value={values.password}
          onChange={(event) => update('password', event.target.value)}
          error={errors.password ?? apiFieldError(apiError, 'password')}
        />
        <p className="text-right text-sm">
          <Link to="/forgot-password" className="font-medium text-brand hover:underline">
            {t('auth.login.forgotPassword')}
          </Link>
        </p>
        <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
          {loginMutation.isPending ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
