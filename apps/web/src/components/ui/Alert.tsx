import type { ReactNode } from 'react';

import { AlertCircleIcon, CheckCircleIcon } from '../icons';

type Tone = 'error' | 'info' | 'success';

const tones: Record<Tone, string> = {
  error: 'border-danger/40 bg-danger/10 text-danger',
  info: 'border-border bg-surface-muted text-fg',
  success: 'border-success/40 bg-success/10 text-success',
};

export function Alert({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const Icon = tone === 'success' ? CheckCircleIcon : AlertCircleIcon;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${tones[tone]}`}
    >
      <Icon className="mt-0.5 shrink-0" width={18} height={18} />
      <div>{children}</div>
    </div>
  );
}
