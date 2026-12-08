import { Link, NavLink, Outlet, useNavigate } from 'react-router';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { buttonClasses } from '../components/ui/buttonStyles';
import { useLogout, useSession } from '../features/authentication/hooks';
import { StatusIndicator } from '../features/system-status/StatusIndicator';
import { useT } from '../i18n';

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
    // Primero se sale de las rutas privadas (evita el salto por la redirección al login)
    // y después se cierra la sesión; la local se cierra aunque la petición falle.
    void navigate('/', { replace: true });
    logout.mutate();
  }

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link to="/" aria-label={t('nav.home')} className="rounded-lg">
          <Logo />
        </Link>
        <nav aria-label={t('nav.mainNavigation')} className="flex flex-wrap items-center gap-1">
          {isAuthenticated ? (
            <>
              <NavLink to="/app" className={navLinkClasses}>
                {t('nav.dashboard')}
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
          <span className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
          <LanguageSwitcher />
          <ThemeToggle />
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
        <StatusIndicator />
      </div>
    </footer>
  );
}

export function MainLayout() {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20 focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-brand-fg"
      >
        {t('nav.skipToContent')}
      </a>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
