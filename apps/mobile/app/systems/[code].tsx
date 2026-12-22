import { Stack, useLocalSearchParams } from 'expo-router';

import { useSystems } from '../../src/features/anatomy/api';
import { StructureList } from '../../src/features/anatomy/StructureList';
import { catalogName } from '../../src/features/anatomy/text';
import { useLocale } from '../../src/i18n';

/** Estructuras de un sistema anatómico. */
export default function SystemScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const locale = useLocale();
  const systems = useSystems();
  return (
    <>
      <Stack.Screen options={{ title: catalogName(systems.data, code, locale) }} />
      <StructureList filters={{ system: code }} />
    </>
  );
}
