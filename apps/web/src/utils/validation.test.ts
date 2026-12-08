import { describe, expect, it } from 'vitest';

import { translate, type Translate } from '../i18n';
import {
  PASSWORD_MIN_LENGTH,
  hasErrors,
  validateLogin,
  validateRegister,
  type RegisterValues,
} from './validation';

const t: Translate = (key, values) => translate('es', key, values);
const REQUIRED = 'Este campo es obligatorio.';

const validRegistration: RegisterValues = {
  firstName: 'Ana',
  lastName: 'Ficticia',
  email: 'ana.ficticia@example.com',
  password: 'Ficticia-Segura-2026!',
  passwordConfirm: 'Ficticia-Segura-2026!',
};

describe('validateLogin', () => {
  it('exige correo y contraseña', () => {
    expect(validateLogin({ email: '   ', password: '' }, t)).toEqual({
      email: REQUIRED,
      password: REQUIRED,
    });
  });

  it.each(['ana', 'ana@', 'ana@example', 'ana @example.com'])('rechaza el correo %j', (email) => {
    expect(validateLogin({ email, password: 'x' }, t).email).toBe(
      'Introduce un correo electrónico válido.',
    );
  });

  it('acepta datos correctos aunque el correo tenga espacios alrededor', () => {
    expect(validateLogin({ email: '  ana@example.com ', password: 'x' }, t)).toEqual({});
  });
});

describe('validateRegister', () => {
  it('acepta un registro válido', () => {
    expect(validateRegister(validRegistration, t)).toEqual({});
  });

  it('exige nombre, apellidos y confirmación', () => {
    const errors = validateRegister(
      { ...validRegistration, firstName: ' ', lastName: '', passwordConfirm: '' },
      t,
    );
    expect(errors).toEqual({ firstName: REQUIRED, lastName: REQUIRED, passwordConfirm: REQUIRED });
  });

  it('aplica la misma longitud mínima que el backend', () => {
    const short = 'a'.repeat(PASSWORD_MIN_LENGTH - 1);
    const errors = validateRegister(
      { ...validRegistration, password: short, passwordConfirm: short },
      t,
    );
    expect(errors.password).toBe('La contraseña debe tener al menos 10 caracteres.');
  });

  it('comprueba que las contraseñas coinciden', () => {
    const errors = validateRegister({ ...validRegistration, passwordConfirm: 'otra-distinta' }, t);
    expect(errors.passwordConfirm).toBe('Las contraseñas no coinciden.');
  });
});

describe('hasErrors', () => {
  it('ignora los campos sin error', () => {
    expect(hasErrors({})).toBe(false);
    expect(hasErrors({ email: undefined })).toBe(false);
    expect(hasErrors({ email: undefined, password: REQUIRED })).toBe(true);
  });
});
