import type { StructureCitation } from '@anatomy-lab/api-client';

import { useT } from '../../../i18n';
import { sourceHref, uniqueSources } from './citations';

export function Bibliography({ citations }: { citations: readonly StructureCitation[] }) {
  const t = useT();
  const sources = uniqueSources(citations);
  if (sources.length === 0) {
    return <p className="text-sm text-fg-muted">{t('atlas.card.bibliographyNone')}</p>;
  }
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm">
      {sources.map(({ source, locators }) => {
        const href = sourceHref(source);
        return (
          <li key={source.id}>
            <span>{source.citation || source.title}</span>
            {locators.length > 0 ? (
              <span className="text-fg-muted"> ({locators.join(', ')})</span>
            ) : null}
            {source.is_fictitious ? (
              <span className="ml-1 rounded bg-warning/15 px-1 text-xs font-semibold text-warning">
                FICTICIO
              </span>
            ) : null}
            {href ? (
              <>
                {' '}
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand underline underline-offset-2 hover:no-underline"
                >
                  {t('atlas.card.sourceLink')}
                </a>
              </>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
