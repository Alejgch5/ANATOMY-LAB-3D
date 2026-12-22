import type { AnatomicalAsset } from '@anatomy-lab/api-client';

import { useLocale, useT } from '../../i18n';
import { FictitiousBadge } from '../atlas/components/FictitiousBadge';
import { localName } from '../atlas/text';

/** Imagen aprobada de la biblioteca: texto alternativo, pie, licencia y atribución. */
export function ImageCard({ image }: { image: AnatomicalAsset }) {
  const t = useT();
  const locale = useLocale();
  const file = image.files.find((entry) => entry.url);
  return (
    <figure className="space-y-2 rounded-xl border border-border bg-surface-raised p-3">
      {file?.url ? (
        <img
          src={file.url}
          alt={localName(image.alt_text, locale)}
          loading="lazy"
          className="w-full rounded-lg border border-border bg-surface"
        />
      ) : null}
      <figcaption className="space-y-1 text-xs text-fg-muted">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
          {image.title}
          {image.is_fictitious ? <FictitiousBadge /> : null}
        </p>
        {localName(image.caption, locale) ? <p>{localName(image.caption, locale)}</p> : null}
        <p>
          {t('learning.image.license', { license: image.provenance.license })} ·{' '}
          {t('learning.image.attribution', { attribution: image.provenance.attribution })}
        </p>
      </figcaption>
    </figure>
  );
}
