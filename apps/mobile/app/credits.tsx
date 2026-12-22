import { StyleSheet, View } from 'react-native';

import { AppText, LoadingState, Screen } from '../src/components';
import { useModels } from '../src/features/anatomy/api';
import { useT } from '../src/i18n';
import { SPACE } from '../src/theme';

/** Créditos y licencias: la atribución de cada modelo (CC BY y CC BY-SA la exigen). */
export default function CreditsScreen() {
  const t = useT();
  const models = useModels();
  return (
    <Screen testID="credits-screen">
      <AppText variant="muted">{t('credits.description')}</AppText>
      <AppText variant="heading">{t('credits.models')}</AppText>
      {models.isPending ? <LoadingState /> : null}
      {(models.data ?? []).map((model) => (
        <View key={model.id} style={styles.item}>
          <AppText variant="label">{model.title}</AppText>
          <AppText variant="muted">{model.provenance.attribution}</AppText>
          <AppText variant="small">
            {model.provenance.license}
            {model.provenance.license_url ? ` · ${model.provenance.license_url}` : ''}
          </AppText>
        </View>
      ))}
      <AppText variant="heading">{t('credits.software')}</AppText>
      <AppText variant="muted">{t('credits.softwareText')}</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({ item: { gap: SPACE.xs } });
