import { Link, NavLink, Outlet, useNavigate } from 'react-router';

import { SlidersIcon } from '../components/icons';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { buttonClasses } from '../components/ui/buttonStyles';
import { GlobalSearch } from '../features/atlas/GlobalSearch';
import { useLogout, useSession } from '../features/authentication/hooks';
import { StatusIndicator } from '../features/system-status/StatusIndicator';
import { useT } from '../i18n';
import { STATIC_EDITION } from '../static-edition/flag';
import { StaticEditionBadge, StaticEditionNotice } from '../static-edition/StaticEdition';

function navLinkClasses({ isActive }: { isActive: boolean }): string {
  return [
    'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-surface-muted text-fg' : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  ].join(' ');
}

function SiteHeader() {
  const t = useT();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useSession();
  const logout = useLogout();

  function handleLogout() {
    // Primero se sale de las rutas privadas y después se cierra la sesión (la local se
    // cierra aunque la petición falle). flushSync confirma la navegación al momento: como
    // transición normal puede quedar pendiente y, si la sesión se borra antes, el guard de
    // /app redirige al login en lugar de a la portada.
    void navigate('/', { replace: true, flushSync: true });
    logout.mutate();
  }

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
      {/* Móvil: logo y preferencias, después el buscador y la navegación (una fila cada uno).
          Desde lg: una sola fila (logo, buscador, navegación, preferencias). */}
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
        <Link to="/" className="rounded-lg">
          <Logo />
          {/* El nombre accesible empieza por el texto visible (WCAG 2.5.3). */}
          <span className="sr-only">: {t('nav.home')}</span>
        </Link>
        <div className="flex items-center gap-1 lg:order-last lg:border-l lg:border-border lg:pl-2">
          <LanguageSwitcher />
          <ThemeToggle />
          <Link
            to="/settings"
            aria-label={t('settings.nav')}
            title={t('settings.nav')}
            className="inline-flex size-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
          >
            <SlidersIcon />
          </Link>
        </div>
        <GlobalSearch className="w-full sm:max-w-sm lg:w-64" />
        <nav
          aria-label={t('nav.mainNavigation')}
          className="flex w-full flex-wrap items-center gap-1 sm:w-auto lg:ml-auto"
        >
          <NavLink to="/atlas" className={navLinkClasses}>
            {t('atlas.nav')}
          </NavLink>
          <NavLink to="/viewer" className={navLinkClasses}>
            {t('viewer.nav')}
          </NavLink>
          <NavLink to="/learning" className={navLinkClasses}>
            {t('learning.nav')}
          </NavLink>
          <NavLink to="/library" className={navLinkClasses}>
            {t('learning.library.nav')}
          </NavLink>
          <NavLink to="/evaluations" className={navLinkClasses}>
            {t('assessments.nav')}
          </NavLink>
          <NavLink to="/plans" className={navLinkClasses}>
            {t('billing.nav')}
          </NavLink>
          {STATIC_EDITION ? null : isAuthenticated ? (
            <>
              <NavLink to="/app" end className={navLinkClasses}>
                {t('nav.dashboard')}
              </NavLink>
              <NavLink to="/app/progress" className={navLinkClasses}>
                {t('nav.progress')}
              </NavLink>
              <NavLink to="/app/courses" className={navLinkClasses}>
                {t('courses.nav')}
              </NavLink>
              {user ? (
                <span className="sr-only">{t('nav.signedInAs', { email: user.email })}</span>
              ) : null}
              <button
                type="button"
                onClick={handleLogout}
                disabled={logout.isPending}
                className={buttonClasses('ghost', 'px-3')}
              >
                {logout.isPending ? t('nav.loggingOut') : t('nav.logout')}
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={navLinkClasses}>
                {t('nav.login')}
              </NavLink>
              <Link to="/register" className={buttonClasses('primary', 'px-3')}>
                {t('nav.register')}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  const t = useT();
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-fg-muted">
        <p>
          © {new Date().getFullYear()} {t('app.name')}. {t('common.footer')}
        </p>
        {STATIC_EDITION ? <StaticEditionBadge /> : <StatusIndicator />}
      </div>
    </footer>
  );
}

/**
 * Estructura común. ``fullscreen`` (visor 3D): sin pie de página y con el contenido ocupando
 * todo el alto disponible bajo la cabecera.
 */
export function MainLayout({ variant = 'default' }: { variant?: 'default' | 'fullscreen' }) {
  const t = useT();
  const fullscreen = variant === 'fullscreen';
  return (
    <div className={fullscreen ? 'flex h-dvh flex-col' : 'flex min-h-dvh flex-col'}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20 focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-brand-fg"
      >
        {t('nav.skipToContent')}
      </a>
      <SiteHeader />
      {STATIC_EDITION && !fullscreen ? <StaticEditionNotice /> : null}
      <main
        id="main-content"
        tabIndex={-1}
        className={
          fullscreen
            ? 'flex min-h-0 flex-1 flex-col overflow-y-auto focus:outline-none lg:overflow-hidden'
            : 'flex-1 focus:outline-none'
        }
      >
        <Outlet />
      </main>
      {fullscreen ? null : <SiteFooter />}
    </div>
  );
}
