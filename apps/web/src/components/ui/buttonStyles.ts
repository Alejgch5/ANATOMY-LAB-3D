export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-brand-fg hover:bg-brand-strong',
  secondary: 'border border-border bg-surface-raised text-fg hover:bg-surface-muted',
  ghost: 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  // Contorno: el texto rojo contrasta con el fondo en los dos temas (AA).
  danger: 'border border-danger text-danger hover:bg-danger/10',
};

/** Clases de botón reutilizables también en enlaces (<Link>). */
export function buttonClasses(variant: ButtonVariant = 'primary', extra = ''): string {
  return [base, variants[variant], extra].filter(Boolean).join(' ');
}
