import type { CourseGroup } from '@anatomy-lab/api-client';

import { useT } from '../../../i18n';
import { SELECT } from './ItemForms';

/** Filtro por grupo de las listas del docente («Todos los grupos» = ''). */
export function GroupFilter({
  groups,
  value,
  onChange,
}: {
  groups: CourseGroup[];
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useT();
  if (groups.length === 0) return null;
  return (
    <label className="block text-sm font-medium">
      {t('courses.common.group')}
      <select className={SELECT} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t('courses.common.allGroups')}</option>
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
          </option>
        ))}
      </select>
    </label>
  );
}
