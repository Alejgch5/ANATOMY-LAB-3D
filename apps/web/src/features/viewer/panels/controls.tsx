import type { InputHTMLAttributes, ReactNode } from 'react';
import { useId } from 'react';

/** Título de sección dentro de un panel. */
export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold tracking-wide text-fg-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

interface RangeProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label: string;
  value: number;
  onValue: (value: number) => void;
}

/** Control deslizante con su etiqueta visible. */
export function RangeField({ label, value, onValue, ...props }: RangeProps) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm">
        {label}
      </label>
      <input
        id={id}
        type="range"
        value={value}
        onChange={(event) => onValue(Number(event.target.value))}
        className="w-full accent-brand"
        {...props}
      />
    </div>
  );
}

export function CheckboxField({
  label,
  checked,
  onChecked,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChecked: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChecked(event.target.checked)}
        className="size-4 accent-brand"
      />
      <span>{label}</span>
    </label>
  );
}

const smallButton =
  'rounded-md border border-border-strong bg-surface-raised px-2.5 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60';

export function SmallButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { className, type = 'button', ...rest } = props;
  return (
    <button type={type} className={[smallButton, className].filter(Boolean).join(' ')} {...rest} />
  );
}
