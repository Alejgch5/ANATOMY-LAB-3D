import type { ReactNode } from 'react';

import { LogoMark } from '../../components/Logo';

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Enlace secundario bajo la tarjeta; se omite si es null. */
  footer: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-2xl border border-border bg-surface-raised p-6 shadow-sm sm:p-8">
        <div className="mb-6 space-y-2 text-center">
          <LogoMark className="mx-auto size-10" />
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-fg-muted">{subtitle}</p>
        </div>
        {children}
      </div>
      {footer ? <p className="mt-6 text-center text-sm text-fg-muted">{footer}</p> : null}
    </div>
  );
}
