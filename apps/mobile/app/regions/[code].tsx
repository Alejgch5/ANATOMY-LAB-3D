import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, ListItem } from '../../src/components';
import { useRegions } from '../../src/features/anatomy/api';
import { StructureList } from '../../src/features/anatomy/StructureList';
import { catalogName } from '../../src/features/anatomy/text';
import { localized, useLocale, useT } from '../../src/i18n';
import { routes } from '../../src/navigation/routes';
import { SPACE, usePalette } from '../../src/theme';

/** Una región: sus subregiones y las estructuras de la región y de sus subregiones. */
export default function RegionScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const palette = usePalette();
  const regions = useRegions();
  const children = (regions.data ?? []).filter((region) => region.parent === code);
  const header =
    children.length > 0 ? (
      <View>
        <View style={[styles.header, { backgroundColor: palette.surfaceMuted }]}>
          <AppText variant="heading">{t('explore.subregions')}</AppText>
        </View>
        {children.map((region) => (
          <ListItem
            key={region.code}
            title={localized(region.name, locale) || region.code}
            subtitle={t('common.structures', { count: region.total_structure_count })}
            onPress={() => router.push(routes.region(region.code))}
          />
        ))}
        <View style={[styles.header, { backgroundColor: palette.surfaceMuted }]}>
          <AppText variant="heading">{t('explore.structuresHeading')}</AppText>
        </View>
      </View>
    ) : null;
  return (
    <>
      <Stack.Screen options={{ title: catalogName(regions.data, code, locale) }} />
      <StructureList filters={{ region: code }} header={header} />
    </>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm },
});
