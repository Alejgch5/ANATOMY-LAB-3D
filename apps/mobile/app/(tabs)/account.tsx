import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Button, Choice, ListItem, Notice, Screen } from '../../src/components';
import { useMyPlan } from '../../src/features/account/api';
import { formatDate, useLocale, useT } from '../../src/i18n';
import { routes } from '../../src/navigation/routes';
import { appConfig } from '../../src/services/appConfig';
import { logout } from '../../src/services/session';
import { usePreferences } from '../../src/stores/preferences';
import { useSessionStore } from '../../src/stores/session';
import { useSyncStore } from '../../src/stores/sync';
import { SPACE } from '../../src/theme';

/**
 * Alto del plan con sus dos líneas (nombre y origen; AppText «label» y «small»), que se reserva
 * mientras llega.
 */
const PLAN_HEIGHT = 20 + SPACE.xs + 16;

/** Mi plan: Free o Plus y de dónde viene. Solo informa: la app no vende suscripciones. */
function PlanSummary() {
  const t = useT();
  const locale = useLocale();
  const plan = useMyPlan().data;
  // Hasta que llega (o mientras no hay conexión) se reserva su sitio: si apareciera de golpe,
  // empujaría «Cerrar sesión» hacia el botón que alguien estuviera tocando.
  if (!plan) {
    return (
      <View
        style={styles.planPlaceholder}
        testID="my-plan-placeholder"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    );
  }
  const until = plan.subscription?.access_until ?? null;
  return (
    <View style={styles.plan} testID="my-plan">
      <AppText variant="label">
        {t('account.planName', { plan: t(`account.plans.${plan.plan}`) })}
      </AppText>
      <AppText variant="small">{t(`account.planSources.${plan.source}`)}</AppText>
      {until ? (
        <AppText variant="small">
          {t('account.planUntil', { date: formatDate(until, locale) })}
        </AppText>
      ) : null}
    </View>
  );
}

/** Sesión, plan, ajustes (idioma, tema y detalle de los modelos), descargas y créditos. */
export default function AccountScreen() {
  const t = useT();
  const router = useRouter();
  const session = useSessionStore();
  const preferences = usePreferences();
  const pending = useSyncStore((state) => state.pending);
  const [busy, setBusy] = useState(false);

  return (
    <Screen testID="account-screen">
      <View style={styles.block}>
        <AppText variant="heading">{t('account.session')}</AppText>
        {session.user ? (
          <>
            <AppText testID="signed-in-as">
              {t('auth.signedInAs', { email: session.user.email })}
            </AppText>
            {session.status === 'offline' ? <Notice text={t('auth.offlineSession')} /> : null}
            <PlanSummary />
            {session.user.email_verification_required && !session.user.email_verified ? (
              <Notice tone="warning" text={t('auth.verifyEmail')} />
            ) : null}
            {pending > 0 ? (
              <Notice
                tone="warning"
                text={t('account.pendingBeforeLogout', { count: pending })}
                testID="pending-before-logout"
              />
            ) : null}
            <Button
              label={t('auth.logout')}
              variant="secondary"
              busy={busy}
              // Se confirma: cerrar la sesión no debe ocurrir por un toque equivocado.
              onPress={() =>
                Alert.alert(t('auth.logout'), t('auth.logoutConfirm'), [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                    text: t('auth.logout'),
                    style: 'destructive',
                    onPress: () => {
                      setBusy(true);
                      void logout().finally(() => setBusy(false));
                    },
                  },
                ])
              }
              testID="logout"
            />
          </>
        ) : (
          <>
            <Button
              label={t('auth.login')}
              onPress={() => router.push(routes.login)}
              testID="open-login"
            />
            <Button
              label={t('auth.registerTitle')}
              variant="secondary"
              onPress={() => router.push(routes.register)}
            />
          </>
        )}
      </View>
      <View style={styles.block}>
        <ListItem
          title={t('account.downloads')}
          onPress={() => router.push(routes.downloads)}
          testID="open-downloads"
        />
        <ListItem title={t('account.credits')} onPress={() => router.push(routes.credits)} />
      </View>
      <View style={styles.block}>
        <AppText variant="heading">{t('account.settings')}</AppText>
        <Choice
          label={t('account.language')}
          value={preferences.locale}
          options={[
            { value: 'es', label: t('account.languages.es') },
            { value: 'en', label: t('account.languages.en') },
          ]}
          onChange={preferences.setLocale}
          testID="setting-language"
        />
        <Choice
          label={t('account.theme')}
          value={preferences.theme}
          options={[
            { value: 'system', label: t('account.themes.system') },
            { value: 'dark', label: t('account.themes.dark') },
            { value: 'light', label: t('account.themes.light') },
          ]}
          onChange={preferences.setTheme}
          testID="setting-theme"
        />
        <Choice
          label={t('account.quality')}
          value={preferences.quality}
          options={[
            { value: 'LOW', label: t('account.qualities.LOW') },
            { value: 'MEDIUM', label: t('account.qualities.MEDIUM') },
          ]}
          onChange={preferences.setQuality}
          testID="setting-quality"
        />
      </View>
      <AppText variant="small">
        {t('account.version', { version: Constants.expoConfig?.version ?? '—' })}
      </AppText>
      <AppText variant="small">{t('account.server', { url: appConfig().apiUrl })}</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: SPACE.md },
  plan: { gap: SPACE.xs },
  planPlaceholder: { minHeight: PLAN_HEIGHT },
});
