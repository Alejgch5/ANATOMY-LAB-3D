/** Marca de ANATOMY LAB 3D: cubo isométrico (3D) con un nodo resaltado (estructura seleccionada). */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" className="fill-surface-muted" />
      <g
        fill="none"
        className="stroke-brand"
        strokeWidth="3.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M32 9 52 20.5v23L32 55 12 43.5v-23Z" />
        <path d="M32 32v23M32 32l20-11.5M32 32 12 20.5" opacity=".55" />
      </g>
      <circle cx="32" cy="32" r="5.5" className="fill-accent" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className="text-base font-bold tracking-tight">
        ANATOMY LAB <span className="text-brand">3D</span>
      </span>
    </span>
  );
}
