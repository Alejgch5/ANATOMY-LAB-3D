import { useEffect } from 'react';
import { Link, useRouteError } from 'react-router';

import { buttonClasses } from '../components/ui/buttonStyles';
import { useT } from '../i18n';

/** Se muestra si una ruta falla al renderizar (error inesperado de la interfaz). */
export function RouteErrorPage() {
  const t = useT();
  const error = useRouteError();

  useEffect(() => {
    // Queda en la consola para el diagnóstico; al usuario no se le muestran detalles internos.
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto max-w-lg space-y-4 px-4 py-24 text-center">
      <h1 className="text-2xl font-bold tracking-tight">{t('errors.unexpected')}</h1>
      <Link to="/" className={buttonClasses('primary')}>
        {t('notFound.back')}
      </Link>
    </section>
  );
}
