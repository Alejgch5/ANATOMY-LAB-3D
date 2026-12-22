import { useState } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import { EmailVerificationNotice } from '../authentication/EmailVerificationNotice';
import { useCurrentUser } from '../authentication/hooks';
import { useAnswerInvitation, useMyInvitations } from '../institutions/api';
import { coursePaths } from './paths';
import { personName } from './text';

/** Invitaciones a mi correo (/app/invitations): aceptar o rechazar (ADR 0045). */
export function InvitationsPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('courses.invitations.title'));
  // El usuario de la API: se actualiza al verificar el correo (el de la sesión, no).
  const user = useCurrentUser().data;
  const verified = user?.email_verified === true;
  // Mientras se carga el usuario no se sabe: el aviso solo sale si el correo está sin verificar.
  const unverified = user !== undefined && !user.email_verified;
  const invitations = useMyInvitations(verified);
  const { accept, decline } = useAnswerInvitation();
  const [outcome, setOutcome] = useState<string | null>(null);
  const answering = accept.isPending || decline.isPending;
  const failure = accept.error ?? decline.error;

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('courses.invitations.title')}</h1>
        <p className="text-fg-muted">{t('courses.invitations.description')}</p>
      </header>
      {unverified ? (
        <>
          <Alert tone="info">{t('courses.invitations.verifyFirst')}</Alert>
          <EmailVerificationNotice />
        </>
      ) : null}
      {outcome ? (
        <Alert tone="success">
          {outcome}{' '}
          <Link to={coursePaths.home} className="font-semibold hover:underline">
            {t('courses.invitations.goToCourses')}
          </Link>
        </Alert>
      ) : null}
      {failure ? <Alert tone="error">{describeError(failure, t)}</Alert> : null}
      {verified && invitations.isPending ? <Spinner label={t('common.loading')} /> : null}
      {invitations.isError ? (
        <Alert tone="error">
          {t('courses.invitations.loadError')} {describeError(invitations.error, t)}
        </Alert>
      ) : null}
      {invitations.data?.length === 0 ? (
        <p className="text-fg-muted">{t('courses.invitations.empty')}</p>
      ) : null}
      <ul className="space-y-4">
        {invitations.data?.map((invitation) => (
          <li key={invitation.id} className="space-y-3 rounded-2xl border border-border p-4">
            <div className="space-y-1">
              <h2 className="font-semibold">{invitation.institution.name}</h2>
              <p className="text-sm">
                {t('courses.invitations.role', {
                  role: t(`courses.institutionRoles.${invitation.role}`),
                })}
              </p>
              <p className="text-sm text-fg-muted">
                {[
                  invitation.invited_by
                    ? t('courses.invitations.invitedBy', {
                        name: personName(invitation.invited_by),
                      })
                    : null,
                  t('courses.invitations.expires', {
                    date: formatDate(locale, invitation.expires_at),
                  }),
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={answering}
                aria-label={`${t('courses.invitations.accept')}: ${invitation.institution.name}`}
                onClick={() =>
                  accept.mutate(invitation.id, {
                    onSuccess: (institution) =>
                      setOutcome(t('courses.invitations.accepted', { name: institution.name })),
                  })
                }
              >
                {t('courses.invitations.accept')}
              </Button>
              <Button
                variant="secondary"
                disabled={answering}
                aria-label={`${t('courses.invitations.decline')}: ${invitation.institution.name}`}
                onClick={() =>
                  decline.mutate(invitation.id, {
                    onSuccess: () => setOutcome(t('courses.invitations.declined')),
                  })
                }
              >
                {t('courses.invitations.decline')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
