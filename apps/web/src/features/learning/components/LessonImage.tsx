import type { LessonImage as LessonImageData } from '@anatomy-lab/api-client';

import { useLocale, useT } from '../../../i18n';
import { localName } from '../../atlas/text';

/** Imagen con su texto alternativo, su pie y su licencia (nunca sin atribución). */
export function LessonImage({ image }: { image: LessonImageData }) {
  const t = useT();
  const locale = useLocale();
  const file = image.files.find((entry) => entry.url) ?? null;
  const caption = localName(image.caption, locale);
  return (
    <figure className="space-y-2">
      {file?.url ? (
        <img
          src={file.url}
          alt={localName(image.alt_text, locale)}
          loading="lazy"
          className="w-full rounded-lg border border-border bg-surface"
        />
      ) : null}
      <figcaption className="space-y-1 text-xs text-fg-muted">
        {caption ? <p>{caption}</p> : null}
        <p>
          {t('learning.image.license', { license: image.attribution.license })} ·{' '}
          {t('learning.image.attribution', { attribution: image.attribution.attribution })}
        </p>
      </figcaption>
    </figure>
  );
}
