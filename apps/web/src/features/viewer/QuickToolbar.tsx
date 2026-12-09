import type { AnatomyViewer, CameraView, ViewerState } from '@anatomy-lab/viewer-core';
import { type ReactNode, useId } from 'react';

import { FrameIcon, MinusIcon, PlusIcon, TargetIcon } from '../../components/icons';
import { type MessageKey, useT } from '../../i18n';

const VIEWS: readonly CameraView[] = [
  'ANTERIOR',
  'POSTERIOR',
  'LEFT',
  'RIGHT',
  'SUPERIOR',
  'INFERIOR',
];

function ToolButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg p-2 text-fg transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

/**
 * Panel inferior del visor (diseño del documento maestro): acercar y alejar, encuadrar,
 * enfocar la selección y vistas anatómicas, al alcance sin abrir las pestañas.
 */
export function QuickToolbar({ viewer, state }: { viewer: AnatomyViewer; state: ViewerState }) {
  const t = useT();
  const viewId = useId();
  return (
    <div
      role="toolbar"
      aria-label={t('viewer.quick.label')}
      // Centrada; en lg, a la izquierda: la ficha de la selección se superpone a la derecha.
      className="pointer-events-auto flex items-center gap-0.5 self-center rounded-xl border border-border bg-surface/90 p-1 shadow lg:self-start xl:self-center"
    >
      <ToolButton label={t('viewer.quick.zoomIn')} onClick={() => viewer.zoom(1)}>
        <PlusIcon width={18} height={18} />
      </ToolButton>
      <ToolButton label={t('viewer.quick.zoomOut')} onClick={() => viewer.zoom(-1)}>
        <MinusIcon width={18} height={18} />
      </ToolButton>
      <ToolButton label={t('viewer.quick.frameAll')} onClick={() => void viewer.frameAll()}>
        <FrameIcon width={18} height={18} />
      </ToolButton>
      <ToolButton
        label={t('viewer.quick.focus')}
        onClick={() => void viewer.focusSelection()}
        disabled={state.selection.length === 0}
      >
        <TargetIcon width={18} height={18} />
      </ToolButton>
      <label htmlFor={viewId} className="sr-only">
        {t('viewer.quick.view')}
      </label>
      {/* Selector de órdenes: cada opción mueve la cámara y el control vuelve a «Vista». En
          móvil se omite (las vistas siguen en la pestaña Herramientas) para no tapar el gizmo. */}
      <select
        id={viewId}
        value=""
        onChange={(event) => {
          const view = event.target.value as CameraView | '';
          if (view) void viewer.setView(view);
        }}
        className="hidden rounded-lg border border-border bg-surface-raised px-1.5 py-1.5 text-xs sm:block"
      >
        <option value="">{t('viewer.quick.view')}</option>
        {VIEWS.map((view) => (
          <option key={view} value={view}>
            {t(`viewer.tools.viewNames.${view}` as MessageKey)}
          </option>
        ))}
      </select>
    </div>
  );
}
