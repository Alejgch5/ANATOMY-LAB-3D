import type { AnatomyViewer, ViewerState } from '@anatomy-lab/viewer-core';

import { useT } from '../../../i18n';
import { layerName } from '../../atlas/text';
import { CheckboxField, PanelSection, RangeField } from './controls';

/** Capas anatómicas (función 10) y disección virtual progresiva (función 11). */
export function LayersPanel({ viewer, state }: { viewer: AnatomyViewer; state: ViewerState }) {
  const t = useT();
  const steps = state.dissectionSteps;
  return (
    <div className="space-y-6">
      <PanelSection title={t('viewer.layers.title')}>
        <ul className="space-y-3">
          {state.layers.map((item) => {
            const name = layerName(t, item.layer);
            return (
              <li key={item.layer} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <CheckboxField
                    label={name}
                    checked={item.visible}
                    onChecked={(visible) => viewer.setLayerVisible(item.layer, visible)}
                  />
                  {item.dissected ? (
                    <span className="rounded bg-warning/15 px-1.5 py-0.5 text-xs text-warning">
                      {t('viewer.layers.removed')}
                    </span>
                  ) : null}
                </div>
                <RangeField
                  label={t('viewer.layers.opacity', { layer: name })}
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(item.opacity * 100)}
                  onValue={(value) => viewer.setLayerOpacity(item.layer, value / 100)}
                />
              </li>
            );
          })}
        </ul>
      </PanelSection>
      {steps.length > 0 ? (
        <PanelSection title={t('viewer.layers.dissection')}>
          <p className="text-xs text-fg-muted">{t('viewer.layers.dissectionHelp')}</p>
          <RangeField
            label={t('viewer.layers.level', { count: state.dissectionLevel, total: steps.length })}
            min={0}
            max={steps.length}
            step={1}
            value={state.dissectionLevel}
            onValue={(value) => viewer.setDissectionLevel(value)}
          />
          <ol className="list-decimal space-y-0.5 pl-5 text-xs text-fg-muted">
            {steps.map((layer, index) => (
              <li
                key={layer}
                className={index < state.dissectionLevel ? 'line-through' : undefined}
              >
                {layerName(t, layer)}
              </li>
            ))}
          </ol>
          <p className="text-xs text-warning">{t('viewer.layers.orderNotice')}</p>
        </PanelSection>
      ) : null}
    </div>
  );
}
