import type { AssessmentMode, PracticeSettings, QuestionKind } from '@anatomy-lab/api-client';
import { type FormEvent, useId, useState } from 'react';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { TextField } from '../../../components/ui/TextField';
import { useLocale, useT } from '../../../i18n';
import { useRegions, useSystems } from '../../atlas/api';
import { localName } from '../../atlas/text';
import { useAssets } from '../../viewer/api';
import { MODEL_KINDS, QUESTION_KINDS } from '../text';

const MODES: AssessmentMode[] = ['PRACTICE', 'EXAM'];
const SELECT =
  'mt-1 w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-fg';

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

function optionalNumber(value: string): number | null {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Práctica libre: tipos de pregunta, alcance, modelo 3D, número, modo y tiempos. */
export function PracticeForm({
  pending,
  onStart,
}: {
  pending: boolean;
  onStart: (settings: PracticeSettings) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const ids = useId();
  const systems = useSystems().data ?? [];
  const regions = useRegions().data ?? [];
  const assets = useAssets().data ?? [];
  const [kinds, setKinds] = useState<QuestionKind[]>(['SYSTEM', 'REGION', 'RELATION']);
  const [systemCodes, setSystemCodes] = useState<string[]>([]);
  const [regionCodes, setRegionCodes] = useState<string[]>([]);
  const [asset, setAsset] = useState('');
  const [count, setCount] = useState('10');
  const [mode, setMode] = useState<AssessmentMode>('PRACTICE');
  const [timeLimit, setTimeLimit] = useState('');
  const [stationSeconds, setStationSeconds] = useState('');
  const [problem, setProblem] = useState('');
  const needsModel = kinds.some((kind) => MODEL_KINDS.includes(kind));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (kinds.length === 0) {
      setProblem(t('assessments.practice.needKinds'));
      return;
    }
    if (needsModel && !asset) {
      setProblem(t('assessments.practice.needModel'));
      return;
    }
    setProblem('');
    onStart({
      kinds,
      system_codes: systemCodes,
      region_codes: regionCodes,
      asset: asset || null,
      question_count: Math.min(50, Math.max(1, optionalNumber(count) ?? 10)),
      mode,
      time_limit_minutes: optionalNumber(timeLimit),
      station_seconds: kinds.includes('SPOTTER') ? optionalNumber(stationSeconds) : null,
      // Contenido real; el ficticio solo llega con un modelo ficticio (datos de desarrollo).
      fictitious: false,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5" aria-labelledby={`${ids}-title`}>
      <div className="space-y-1">
        <h2 id={`${ids}-title`} className="text-xl font-semibold">
          {t('assessments.practice.title')}
        </h2>
        <p className="text-sm text-fg-muted">{t('assessments.practice.description')}</p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('assessments.practice.kinds')}</legend>
        {QUESTION_KINDS.map((kind) => (
          <label key={kind} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={kinds.includes(kind)}
              onChange={() => setKinds(toggle(kinds, kind))}
            />
            <span>
              <span className="font-medium">{t(`assessments.kinds.${kind}`)}</span>
              <span className="block text-xs text-fg-muted">
                {t(`assessments.kindHints.${kind}`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t('assessments.practice.systems')}</legend>
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {systems.map((system) => (
              <label key={system.code} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={systemCodes.includes(system.code)}
                  onChange={() => setSystemCodes(toggle(systemCodes, system.code))}
                />
                {localName(system.name, locale)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t('assessments.practice.regions')}</legend>
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {regions.map((region) => (
              <label
                key={region.code}
                className={`flex items-center gap-2 text-sm ${region.parent ? 'pl-4' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={regionCodes.includes(region.code)}
                  onChange={() => setRegionCodes(toggle(regionCodes, region.code))}
                />
                {localName(region.name, locale)}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-xs text-fg-muted">{t('assessments.practice.scopeHint')}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {t('assessments.practice.model')}
          <select className={SELECT} value={asset} onChange={(e) => setAsset(e.target.value)}>
            <option value="">{t('assessments.practice.noModel')}</option>
            {assets.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.title}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs font-normal text-fg-muted">
            {t('assessments.practice.modelHint')}
          </span>
        </label>
        <TextField
          label={t('assessments.practice.count')}
          type="number"
          min={1}
          max={50}
          value={count}
          onChange={(event) => setCount(event.target.value)}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('assessments.practice.mode')}</legend>
        {MODES.map((value) => (
          <label key={value} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name={`${ids}-mode`}
              className="mt-1"
              checked={mode === value}
              onChange={() => setMode(value)}
            />
            <span>
              <span className="font-medium">{t(`assessments.modes.${value}`)}</span>
              <span className="block text-xs text-fg-muted">
                {t(`assessments.modeHints.${value}`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('assessments.practice.timeLimit')}
          hint={t('assessments.practice.timeLimitHint')}
          type="number"
          min={1}
          max={180}
          value={timeLimit}
          onChange={(event) => setTimeLimit(event.target.value)}
        />
        {kinds.includes('SPOTTER') ? (
          <TextField
            label={t('assessments.practice.stationSeconds')}
            hint={t('assessments.practice.stationSecondsHint')}
            type="number"
            min={10}
            max={600}
            value={stationSeconds}
            onChange={(event) => setStationSeconds(event.target.value)}
          />
        ) : null}
      </div>

      {problem ? <Alert tone="error">{problem}</Alert> : null}
      <Button type="submit" disabled={pending}>
        {pending ? t('assessments.home.starting') : t('assessments.practice.start')}
      </Button>
    </form>
  );
}
