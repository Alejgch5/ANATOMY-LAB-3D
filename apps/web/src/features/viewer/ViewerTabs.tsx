import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react';

export interface ViewerTab {
  id: string;
  label: string;
  content: ReactNode;
}

/** Pestañas accesibles (patrón WAI-ARIA: flechas, Inicio y Fin cambian de pestaña). */
export function ViewerTabs({ tabs, label }: { tabs: ViewerTab[]; label: string }) {
  const [selected, setActive] = useState(tabs[0]?.id ?? '');
  // Si la pestaña elegida desaparece (p. ej., al salir de la guía), se muestra la primera.
  const active = tabs.some((tab) => tab.id === selected) ? selected : (tabs[0]?.id ?? '');
  const prefix = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === active);
    const moves: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    setActive(tab.id);
    buttons.current[next]?.focus();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-border px-1"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${prefix}-${tab.id}-tab`}
            aria-controls={`${prefix}-${tab.id}-panel`}
            aria-selected={tab.id === active}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => setActive(tab.id)}
            className={[
              'border-b-2 px-1.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors',
              tab.id === active
                ? 'border-brand text-fg'
                : 'border-transparent text-fg-muted hover:text-fg',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${prefix}-${tab.id}-panel`}
          aria-labelledby={`${prefix}-${tab.id}-tab`}
          hidden={tab.id !== active}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto p-4 focus:outline-none"
        >
          {tab.id === active ? tab.content : null}
        </div>
      ))}
    </div>
  );
}
