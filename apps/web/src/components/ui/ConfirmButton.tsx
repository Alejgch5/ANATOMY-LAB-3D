import { useState } from 'react';

import { useT } from '../../i18n';
import { Button } from './Button';
import type { ButtonVariant } from './buttonStyles';

/**
 * Botón para acciones que no se deshacen: el primer clic muestra la advertencia y pide
 * confirmación en la propia página (sin diálogos del navegador).
 */
export function ConfirmButton({
  label,
  warning,
  onConfirm,
  pending = false,
  disabled = false,
  variant = 'secondary',
  accessibleLabel,
}: {
  label: string;
  warning: string;
  onConfirm: () => void;
  pending?: boolean;
  disabled?: boolean;
  variant?: ButtonVariant;
  /** Nombre accesible cuando la etiqueta visible no basta («Eliminar» → «Eliminar Grupo A»). */
  accessibleLabel?: string;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        variant={variant}
        disabled={disabled || pending}
        aria-label={accessibleLabel}
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  }
  return (
    <div role="group" aria-label={accessibleLabel ?? label} className="space-y-2">
      <p className="text-sm text-fg-muted">{warning}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          disabled={pending}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {t('courses.common.confirm')}
        </Button>
        <Button variant="secondary" onClick={() => setAsking(false)}>
          {t('courses.common.cancel')}
        </Button>
      </div>
    </div>
  );
}
