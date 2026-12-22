import { type KeyboardEvent, type ReactNode, useId, useRef } from 'react';

export interface TabOption<T extends string> {
  value: T;
  label: string;
}

/**
 * Pestañas con el patrón WAI-ARIA: las flechas, Inicio y Fin cambian de pestaña. Solo se
 * monta el panel de la pestaña elegida (`children`).
 */
export function Tabs<T extends string>({
  label,
  tabs,
  selected,
  onSelect,
  children,
}: {
  label: string;
  tabs: readonly TabOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  children: ReactNode;
}) {
  const prefix = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.value === selected);
    const moves: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = moves[event.key];
    const tab = next === undefined ? undefined : tabs[next];
    if (next === undefined || !tab) return;
    event.preventDefault();
    onSelect(tab.value);
    buttons.current[next]?.focus();
  }

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex flex-wrap gap-1 border-b border-border"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.value}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${prefix}-${tab.value}-tab`}
            aria-controls={`${prefix}-${tab.value}-panel`}
            aria-selected={selected === tab.value}
            tabIndex={selected === tab.value ? 0 : -1}
            onClick={() => onSelect(tab.value)}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${
              selected === tab.value
                ? 'border-brand text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${prefix}-${selected}-panel`}
        aria-labelledby={`${prefix}-${selected}-tab`}
      >
        {children}
      </div>
    </div>
  );
}
