import { useT } from '../../../i18n';

/** Marca visible del contenido ficticio (nunca se presenta como anatomía validada). */
export function FictitiousBadge() {
  const t = useT();
  return (
    <span
      title={t('atlas.fictitious')}
      className="rounded bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold text-warning"
    >
      FICTICIO
    </span>
  );
}
