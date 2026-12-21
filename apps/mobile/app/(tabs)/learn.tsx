import { AppText, Screen } from '../../src/components';
import { useT } from '../../src/i18n';

/** Aprender: actividades y evaluaciones (se completa con el visor, ADR 0041). */
export default function LearnScreen() {
  const t = useT();
  return (
    <Screen>
      <AppText variant="heading">{t('learning.title')}</AppText>
    </Screen>
  );
}
