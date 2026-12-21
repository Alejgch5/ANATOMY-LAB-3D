import { ApiError, type LoginRequest, type RegisterRequest } from '@anatomy-lab/api-client';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Notice, Screen, TextField } from '../../components';
import { type MessageKey, useT } from '../../i18n';
import { routes } from '../../navigation/routes';
import { publicClient, unwrap } from '../../services/http';
import { establishSession } from '../../services/session';
import { SPACE } from '../../theme';

type Mode = 'login' | 'register';
type Field = 'email' | 'password' | 'first_name' | 'last_name';

const FIELDS: Record<Mode, readonly Field[]> = {
  login: ['email', 'password'],
  register: ['first_name', 'last_name', 'email', 'password'],
};
const LABELS: Record<Field, MessageKey> = {
  email: 'auth.email',
  password: 'auth.password',
  first_name: 'auth.firstName',
  last_name: 'auth.lastName',
};

/** Inicio de sesión y registro con los endpoints nativos (ADR 0042). */
export function AuthForm({ mode }: { mode: Mode }) {
  const t = useT();
  const router = useRouter();
  const [values, setValues] = useState<Record<Field, string>>({
    email: '',
    password: '',
    first_name: '',
    last_name: '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const missing = FIELDS[mode].filter((field) => !values[field].trim());
    if (missing.length > 0) {
      setErrors(Object.fromEntries(missing.map((field) => [field, t('auth.required')])));
      return;
    }
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const session =
        mode === 'login'
          ? await unwrap(
              publicClient.POST('/api/v1/auth/native/login/', {
                body: {
                  email: values.email.trim(),
                  password: values.password,
                } satisfies LoginRequest,
              }),
            )
          : await unwrap(
              publicClient.POST('/api/v1/auth/native/register/', {
                body: {
                  email: values.email.trim(),
                  password: values.password,
                  first_name: values.first_name.trim(),
                  last_name: values.last_name.trim(),
                } satisfies RegisterRequest,
              }),
            );
      await establishSession(session);
      if (router.canGoBack()) router.back();
      else router.replace(routes.atlas);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setMessage(t('auth.invalid'));
      else if (error instanceof ApiError && Object.keys(error.errors).length > 0) {
        setErrors(
          Object.fromEntries(
            Object.entries(error.errors).map(([field, list]) => [field, list.join(' ')]),
          ),
        );
        if (error.errors.non_field_errors) setMessage(error.errors.non_field_errors.join(' '));
      } else if (error instanceof ApiError && error.status === 0) {
        setMessage(t('common.needsConnection'));
      } else setMessage(error instanceof ApiError ? error.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen testID={`${mode}-screen`}>
      <AppText variant="title">
        {t(mode === 'login' ? 'auth.loginTitle' : 'auth.registerTitle')}
      </AppText>
      {message ? <Notice tone="danger" text={message} testID="auth-error" /> : null}
      <View style={styles.form}>
        {FIELDS[mode].map((field, index, fields) => (
          <TextField
            key={field}
            label={t(LABELS[field])}
            value={values[field]}
            onChangeText={(value) => setValues((current) => ({ ...current, [field]: value }))}
            error={errors[field]}
            autoCapitalize={field === 'email' || field === 'password' ? 'none' : 'words'}
            autoComplete={
              field === 'email' ? 'email' : field === 'password' ? 'password' : undefined
            }
            keyboardType={field === 'email' ? 'email-address' : 'default'}
            secureTextEntry={field === 'password'}
            textContentType={
              field === 'password' ? 'password' : field === 'email' ? 'emailAddress' : undefined
            }
            // Intro en el último campo envía el formulario.
            returnKeyType={index === fields.length - 1 ? 'go' : 'next'}
            onSubmitEditing={index === fields.length - 1 ? () => void submit() : undefined}
            testID={`auth-${field}`}
          />
        ))}
        <Button
          label={busy ? t('auth.sending') : t(mode === 'login' ? 'auth.login' : 'auth.register')}
          busy={busy}
          onPress={() => void submit()}
          testID="auth-submit"
        />
        <Button
          label={t(mode === 'login' ? 'auth.noAccount' : 'auth.haveAccount')}
          variant="ghost"
          onPress={() => router.replace(mode === 'login' ? routes.register : routes.login)}
        />
      </View>
      <AppText variant="small">{t('auth.secureStorage')}</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { gap: SPACE.md } });
