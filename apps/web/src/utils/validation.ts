import type { Translate } from '../i18n';

/** Longitud mínima de contraseña (debe coincidir con MinimumLengthValidator del backend). */
export const PASSWORD_MIN_LENGTH = 10;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

export interface LoginValues {
  email: string;
  password: string;
}

export interface RegisterValues extends LoginValues {
  firstName: string;
  lastName: string;
  passwordConfirm: string;
}

/**
 * Validación previa en el cliente para dar respuesta inmediata. El backend vuelve a
 * validarlo todo: esta comprobación nunca sustituye a la del servidor.
 */
export function validateLogin(values: LoginValues, t: Translate): FieldErrors<keyof LoginValues> {
  const errors: FieldErrors<keyof LoginValues> = {};
  if (!values.email.trim()) {
    errors.email = t('auth.validation.required');
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = t('auth.validation.email');
  }
  if (!values.password) {
    errors.password = t('auth.validation.required');
  }
  return errors;
}

export function validateRegister(
  values: RegisterValues,
  t: Translate,
): FieldErrors<keyof RegisterValues> {
  const errors: FieldErrors<keyof RegisterValues> = validateLogin(values, t);
  if (!values.firstName.trim()) {
    errors.firstName = t('auth.validation.required');
  }
  if (!values.lastName.trim()) {
    errors.lastName = t('auth.validation.required');
  }
  if (values.password && values.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = t('auth.validation.passwordLength', { min: PASSWORD_MIN_LENGTH });
  }
  if (!values.passwordConfirm) {
    errors.passwordConfirm = t('auth.validation.required');
  } else if (values.password !== values.passwordConfirm) {
    errors.passwordConfirm = t('auth.validation.passwordMismatch');
  }
  return errors;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}
