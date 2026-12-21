import { ApiError } from '@anatomy-lab/api-client';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, LoadingState, Notice, Screen } from '../../src/components';
import {
  useRegions,
  useStructureCard,
  useStructureModels,
  useStructureRelations,
  useSystems,
} from '../../src/features/anatomy/api';
import { StructureCardView } from '../../src/features/anatomy/StructureCardView';
import { useT } from '../../src/i18n';
import { routes } from '../../src/navigation/routes';
import { OfflineUnavailableError } from '../../src/offline/fallback';
import { SPACE } from '../../src/theme';

/** Ficha anatómica de una estructura publicada. */
export default function StructureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const router = useRouter();
  const card = useStructureCard(id);
  const relations = useStructureRelations(id);
  const models = useStructureModels(id);
  const systems = useSystems();
  const regions = useRegions();

  if (card.isPending) return <LoadingState />;
  if (card.isError) {
    const error = card.error;
    if (error instanceof OfflineUnavailableError) {
      return (
        <Screen>
          <Notice tone="warning" text={t('structure.notDownloaded')} />
        </Screen>
      );
    }
    return error instanceof ApiError && error.status === 404 ? (
      <Screen>
        <Notice tone="warning" text={t('structure.notFound')} />
      </Screen>
    ) : (
      <ErrorState onRetry={() => void card.refetch()} />
    );
  }

  const modelButtons =
    (models.data ?? []).length > 0 ? (
      <View style={styles.models}>
        <AppText variant="label">{t('structure.viewIn3d')}</AppText>
        {(models.data ?? []).map((model) => (
          <Button
            key={model.id}
            label={model.title}
            variant="secondary"
            onPress={() => router.push(routes.viewer(model.id, id))}
            testID={`open-model-${model.id}`}
          />
        ))}
      </View>
    ) : null;

  return (
    <Screen testID="structure-screen">
      <StructureCardView
        card={card.data}
        relations={relations.data ?? []}
        systems={systems.data}
        regions={regions.data}
        onOpenStructure={(other) => router.push(routes.structure(other))}
        models={modelButtons}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ models: { gap: SPACE.sm } });
