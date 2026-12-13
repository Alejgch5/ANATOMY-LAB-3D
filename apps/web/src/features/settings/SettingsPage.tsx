import type { QualityName } from '@anatomy-lab/viewer-core';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { type Locale, usePreferencesStore } from '../../stores/preferencesStore';
import { describeError } from '../../utils/errors';
import { requestPasswordReset } from '../authentication/api';
import { EmailVerificationNotice } from '../authentication/EmailVerificationNotice';
import { useCurrentUser, useSession } from '../authentication/hooks';
import { useViewerPreferences } from '../viewer/viewerPreferences';

const QUALITIES: QualityName[] = ['LOW', 'MEDIUM', 'HIGH'];
/** Cada idioma se nombra en su propio idioma, como en la cabecera. */
const LANGUAGES: { locale: Locale; name: string }[] = [
  { locale: 'es', name: 'Español' },
  { locale: 'en', name: 'English' },
];

function Choices({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      {children}
    </fieldset>
  );
}

function Choice({
  name,
  label,
  checked,
  onSelect,
  lang,
}: {
  name: string;
  label: string;
  checked: boolean;
  onSelect: () => void;
  lang?: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm" lang={lang}>
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="accent-brand"
      />
      {label}
    </label>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border border-border bg-surface-raised p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function AccountPanel() {
  const t = useT();
  const user = useCurrentUser().data;
  const reset = useMutation({ mutationFn: requestPasswordReset });
  if (!user) return null;
  return (
    <Panel title={t('settings.account.title')}>
      <dl className="space-y-1 text-sm">
        <dt className="font-semibold">{t('settings.account.email')}</dt>
        <dd className="flex flex-wrap items-center gap-2">
          {user.email}
          {user.email_verified ? (
            <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
              {t('settings.account.verified')}
            </span>
          ) : null}
        </dd>
      </dl>
      <EmailVerificationNotice />
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{t('settings.account.password')}</h3>
        <p className="text-sm text-fg-muted">{t('settings.account.passwordHelp')}</p>
        {reset.isSuccess ? (
          <Alert tone="success">{t('settings.account.sent', { email: user.email })}</Alert>
        ) : (
          <Button
            variant="secondary"
            disabled={reset.isPending}
            onClick={() => reset.mutate(user.email)}
          >
            {reset.isPending ? t('settings.account.sending') : t('settings.account.sendLink')}
          </Button>
        )}
        {reset.isError ? <Alert tone="error">{describeError(reset.error, t)}</Alert> : null}
      </div>
    </Panel>
  );
}

/**
 * Configuración (/settings): tema, idioma y preferencias del visor 3D, que se guardan en el
 * navegador, y, con sesión, la cuenta (verificación del correo y cambio de contraseña).
 */
export function SettingsPage() {
  const t = useT();
  useDocumentTitle(t('settings.title'));
  const { theme, setTheme, locale, setLocale } = usePreferencesStore();
  const viewer = useViewerPreferences();
  const { isAuthenticated } = useSession();

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('settings.title')}</h1>
        <p className="text-fg-muted">{t('settings.description')}</p>
      </header>

      <Panel title={t('settings.appearance')}>
        <div className="grid gap-6 sm:grid-cols-2">
          <Choices legend={t('settings.appearance')}>
            {(['dark', 'light'] as const).map((value) => (
              <Choice
                key={value}
                name="theme"
                label={t(`settings.themes.${value}`)}
                checked={theme === value}
                onSelect={() => setTheme(value)}
              />
            ))}
          </Choices>
          <Choices legend={t('settings.language')}>
            {LANGUAGES.map((language) => (
              <Choice
                key={language.locale}
                name="language"
                lang={language.locale}
                label={language.name}
                checked={locale === language.locale}
                onSelect={() => setLocale(language.locale)}
              />
            ))}
          </Choices>
        </div>
      </Panel>

      <Panel title={t('settings.viewer.title')}>
        <div className="grid gap-6 sm:grid-cols-2">
          <Choices legend={t('settings.viewer.quality')}>
            <Choice
              name="quality"
              label={t('settings.viewer.qualityAuto')}
              checked={viewer.quality === null}
              onSelect={() => viewer.setQuality(null)}
            />
            {QUALITIES.map((quality) => (
              <Choice
                key={quality}
                name="quality"
                label={t(`viewer.performance.qualityNames.${quality}`)}
                checked={viewer.quality === quality}
                onSelect={() => viewer.setQuality(quality)}
              />
            ))}
          </Choices>
          <Choices legend={t('settings.viewer.motion')}>
            {(
              [
                ['system', null],
                ['on', true],
                ['off', false],
              ] as const
            ).map(([key, value]) => (
              <Choice
                key={key}
                name="motion"
                label={t(`settings.viewer.motionOptions.${key}`)}
                checked={viewer.animateCamera === value}
                onSelect={() => viewer.setAnimateCamera(value)}
              />
            ))}
          </Choices>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={viewer.autoQuality}
            onChange={(event) => viewer.setAutoQuality(event.target.checked)}
            className="accent-brand"
          />
          {t('viewer.performance.auto')}
        </label>
      </Panel>

      {isAuthenticated ? (
        <AccountPanel />
      ) : (
        <p className="text-sm">
          <Link to="/login?next=/settings" className="font-semibold text-brand hover:underline">
            {t('settings.account.signIn')}
          </Link>
        </p>
      )}
    </section>
  );
}
