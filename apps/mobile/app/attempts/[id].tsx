import { useLocalSearchParams } from 'expo-router';

import { ErrorState, LoadingState } from '../../src/components';
import { useAttempt } from '../../src/features/assessments/api';
import { AttemptPlayer } from '../../src/features/assessments/AttemptPlayer';

/** Un intento del laboratorio de evaluación (necesita conexión: el servidor corrige). */
export default function AttemptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const attempt = useAttempt(id);
  if (attempt.isPending) return <LoadingState />;
  if (attempt.isError) return <ErrorState onRetry={() => void attempt.refetch()} />;
  return <AttemptPlayer attempt={attempt.data} />;
}
