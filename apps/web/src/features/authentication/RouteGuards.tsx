import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';

import { Spinner } from '../../components/ui/Spinner';
import { useT } from '../../i18n';
import { STATIC_EDITION } from '../../static-edition/flag';
import { StaticEditionUnavailablePage } from '../../static-edition/StaticEdition';
import { safeNextPath } from '../../utils/navigation';
import { useSession } from './hooks';

function SessionPending() {
  const t = useT();
  return (
    <div className="flex justify-center py-24">
      <Spinner label={t('common.loading')} />
    </div>
  );
}

/** Protege las rutas privadas. La autorización real la aplica siempre el backend. */
export function RequireAuth() {
  const { status } = useSession();
  const location = useLocation();

  if (STATIC_EDITION) {
    return <StaticEditionUnavailablePage />;
  }

  if (status === 'unknown') {
    return <SessionPending />;
  }
  if (status === 'anonymous') {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

/**
 * Evita mostrar el login o el registro a quien ya tiene sesión. También completa el
 * inicio de sesión: en cuanto hay sesión, lleva al destino de ?next= (validado) o al
 * panel. Se hace aquí y no en el formulario porque este guard desmonta el formulario
 * en cuanto cambia la sesión, antes de que terminen sus callbacks.
 */
export function RedirectIfAuthenticated() {
  const { status } = useSession();
  const [searchParams] = useSearchParams();

  if (STATIC_EDITION) {
    return <StaticEditionUnavailablePage />;
  }

  if (status === 'unknown') {
    return <SessionPending />;
  }
  if (status === 'authenticated') {
    return <Navigate to={safeNextPath(searchParams.get('next'))} replace />;
  }
  return <Outlet />;
}
