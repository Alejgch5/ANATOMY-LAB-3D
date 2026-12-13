import type { ActivityProgress } from '@anatomy-lab/api-client';

import { useT } from '../../../i18n';

/** Estado del usuario en una actividad («en curso · paso 2 de 4», «completada»). */
export function ProgressStatus({ progress }: { progress: ActivityProgress | undefined }) {
  const t = useT();
  if (!progress || progress.status === 'NOT_STARTED') return null;
  const completed = progress.status === 'COMPLETED';
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
        completed ? 'bg-success/15 text-success' : 'bg-brand/10 text-brand-strong'
      }`}
    >
      {completed
        ? t('learning.status.COMPLETED')
        : t('learning.status.IN_PROGRESS', {
            step: progress.position + 1,
            total: progress.step_count ?? progress.position + 1,
          })}
    </span>
  );
}
