import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';
import { useT } from '../../../i18n';
import { describeError } from '../../../utils/errors';
import { useImages } from '../../library/api';
import { ImageCard } from '../../library/ImageCard';
import { useLearningItems } from '../api';
import { ActivityCard } from './ActivityCard';

/**
 * «Aprende más» en la ficha de una estructura: las actividades publicadas que la tratan
 * (como estructura clave o en alguno de sus pasos) y las imágenes aprobadas que la
 * representan.
 */
export function RelatedLearning({ structureId }: { structureId: string }) {
  const t = useT();
  const activities = useLearningItems({ structure: structureId });
  const images = useImages(structureId);

  return (
    <section
      aria-labelledby="related-title"
      className="space-y-4 rounded-xl border border-border p-4"
    >
      <h2 id="related-title" className="text-lg font-semibold">
        {t('learning.related.title')}
      </h2>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{t('learning.related.activities')}</h3>
        {activities.isError ? (
          <Alert tone="error">
            {t('learning.home.loadError')} {describeError(activities.error, t)}
          </Alert>
        ) : !activities.data ? (
          <Spinner label={t('common.loading')} />
        ) : activities.data.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('learning.related.none')}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {activities.data.map((item) => (
              <li key={item.id}>
                <ActivityCard item={item} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Las imágenes solo se muestran si existen: su ausencia no es información útil. */}
      {images.data && images.data.length > 0 ? (
        <div className="space-y-3">
          <h3 className="text-base font-semibold">{t('learning.related.images')}</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {images.data.map((image) => (
              <li key={image.id}>
                <ImageCard image={image} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
