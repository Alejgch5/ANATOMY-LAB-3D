import type {
  AnatomyViewer,
  CameraView,
  LabelsMode,
  PlaneAxis,
  ViewerState,
} from '@anatomy-lab/viewer-core';

import { type MessageKey, useT } from '../../../i18n';
import { CheckboxField, PanelSection, RangeField, SmallButton } from './controls';

const VIEWS: readonly CameraView[] = [
  'ANTERIOR',
  'POSTERIOR',
  'LEFT',
  'RIGHT',
  'SUPERIOR',
  'INFERIOR',
];
const PLANES: readonly PlaneAxis[] = ['SAGITTAL', 'CORONAL', 'TRANSVERSE'];
const LABEL_MODES: readonly LabelsMode[] = ['none', 'selection', 'all'];

interface ToolsPanelProps {
  viewer: AnatomyViewer;
  state: ViewerState;
  animateCamera: boolean;
  onAnimateCamera: (value: boolean) => void;
  onLabels: (mode: LabelsMode) => void;
}

/**
 * Vistas predefinidas (16), cámara configurable (15), planos anatómicos (17) y etiquetas (12).
 */
export function ToolsPanel({
  viewer,
  state,
  animateCamera,
  onAnimateCamera,
  onLabels,
}: ToolsPanelProps) {
  const t = useT();
  return (
    <div className="space-y-6">
      <PanelSection title={t('viewer.tools.views')}>
        <div className="grid grid-cols-2 gap-2">
          {VIEWS.map((view) => (
            <SmallButton key={view} onClick={() => void viewer.setView(view)}>
              {t(`viewer.tools.viewNames.${view}` as MessageKey)}
            </SmallButton>
          ))}
        </div>
        <SmallButton onClick={() => void viewer.frameAll()}>
          {t('viewer.tools.frameAll')}
        </SmallButton>
        <p className="text-xs text-fg-muted">{t('viewer.tools.axesHelp')}</p>
      </PanelSection>

      <PanelSection title={t('viewer.tools.planes')}>
        {PLANES.map((axis) => {
          const plane = state.planes[axis];
          const name = t(`viewer.tools.planeNames.${axis}` as MessageKey);
          return (
            <div key={axis} className="space-y-2 rounded-lg border border-border p-2">
              <CheckboxField
                label={t('viewer.tools.planeEnable', { plane: name })}
                checked={plane.enabled}
                onChecked={(enabled) => viewer.setPlane(axis, { enabled })}
              />
              <RangeField
                label={t('viewer.tools.planePosition', { plane: name })}
                min={-100}
                max={100}
                step={1}
                value={Math.round(plane.position * 100)}
                disabled={!plane.enabled}
                onValue={(value) => viewer.setPlane(axis, { position: value / 100 })}
              />
              <CheckboxField
                label={t('viewer.tools.planeFlip', { plane: name })}
                checked={plane.flipped}
                disabled={!plane.enabled}
                onChecked={(flipped) => viewer.setPlane(axis, { flipped })}
              />
            </div>
          );
        })}
        <SmallButton onClick={() => viewer.resetPlanes()}>
          {t('viewer.tools.resetPlanes')}
        </SmallButton>
      </PanelSection>

      <PanelSection title={t('viewer.tools.camera')}>
        <RangeField
          label={t('viewer.tools.fov', { value: state.fov })}
          min={20}
          max={75}
          step={1}
          value={state.fov}
          onValue={(value) => viewer.setFov(value)}
        />
        <CheckboxField
          label={t('viewer.tools.motion')}
          checked={animateCamera}
          onChecked={onAnimateCamera}
        />
      </PanelSection>

      <PanelSection title={t('viewer.tools.labels')}>
        <fieldset className="space-y-1">
          <legend className="sr-only">{t('viewer.tools.labels')}</legend>
          {LABEL_MODES.map((mode) => (
            <label key={mode} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="viewer-labels"
                value={mode}
                checked={state.labels === mode}
                onChange={() => onLabels(mode)}
                className="accent-brand"
              />
              {t(`viewer.tools.labelModes.${mode}` as MessageKey)}
            </label>
          ))}
        </fieldset>
      </PanelSection>

      <SmallButton onClick={() => viewer.resetAll()}>{t('viewer.tools.resetAll')}</SmallButton>
    </div>
  );
}
