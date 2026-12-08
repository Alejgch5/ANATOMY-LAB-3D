import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { apiFieldError, describeError } from '../../utils/errors';
import {
  PASSWORD_MIN_LENGTH,
  hasErrors,
  validateRegister,
  type FieldErrors,
  type RegisterValues,
} from '../../utils/validation';
import { AuthCard } from './AuthCard';
import { useRegister } from './hooks';

const EMPTY_VALUES: RegisterValues = {
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  passwordConfirm: '',
};

export function RegisterPage() {
  const t = useT();
  useDocumentTitle(t('auth.register.title'));
  const registerMutation = useRegister();
  const [values, setValues] = useState<RegisterValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<FieldErrors<keyof RegisterValues>>({});

  function update(field: keyof RegisterValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    // El error del servidor corresponde a los datos ya enviados: deja de ser válido.
    if (registerMutation.isError) {
      registerMutation.reset();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors = validateRegister(values, t);
    setErrors(validationErrors);
    if (hasErrors(validationErrors)) {
      return;
    }
    // Al establecerse la sesión, RedirectIfAuthenticated lleva al panel.
    registerMutation.mutate({
      email: values.email.trim(),
      password: values.password,
      first_name: values.firstName.trim(),
      last_name: values.lastName.trim(),
    });
  }

  const apiError = registerMutation.error;
  // Solo se muestra el mensaje general si el error no se asocia a un campo concreto.
  const hasFieldErrors =
    !!apiFieldError(apiError, 'email') ||
    !!apiFieldError(apiError, 'password') ||
    !!apiFieldError(apiError, 'first_name') ||
    !!apiFieldError(apiError, 'last_name');

  return (
    <AuthCard
      title={t('auth.register.title')}
      subtitle={t('auth.register.subtitle')}
      footer={
        <>
          {t('auth.register.haveAccount')}{' '}
          <Link to="/login" className="font-semibold text-brand hover:underline">
            {t('auth.register.signIn')}
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {apiError && !hasFieldErrors ? (
          <Alert tone="error">{describeError(apiError, t)}</Alert>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('auth.fields.firstName')}
            name="firstName"
            autoComplete="given-name"
            value={values.firstName}
            onChange={(event) => update('firstName', event.target.value)}
            error={errors.firstName ?? apiFieldError(apiError, 'first_name')}
          />
          <TextField
            label={t('auth.fields.lastName')}
            name="lastName"
            autoComplete="family-name"
            value={values.lastName}
            onChange={(event) => update('lastName', event.target.value)}
            error={errors.lastName ?? apiFieldError(apiError, 'last_name')}
          />
        </div>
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
          autoComplete="new-password"
          value={values.password}
          onChange={(event) => update('password', event.target.value)}
          hint={t('auth.register.passwordHint', { min: PASSWORD_MIN_LENGTH })}
          error={errors.password ?? apiFieldError(apiError, 'password')}
        />
        <TextField
          label={t('auth.fields.passwordConfirm')}
          type="password"
          name="passwordConfirm"
          autoComplete="new-password"
          value={values.passwordConfirm}
          onChange={(event) => update('passwordConfirm', event.target.value)}
          error={errors.passwordConfirm}
        />
        <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
          {registerMutation.isPending ? t('auth.register.submitting') : t('auth.register.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
