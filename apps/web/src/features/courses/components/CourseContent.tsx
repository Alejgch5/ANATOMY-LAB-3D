import type { CourseDetail, CourseItem, CourseModule } from '@anatomy-lab/api-client';
import { type FormEvent, useState } from 'react';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { ConfirmButton } from '../../../components/ui/ConfirmButton';
import { TextField } from '../../../components/ui/TextField';
import { useLocale, useT } from '../../../i18n';
import { apiFieldError, describeError } from '../../../utils/errors';
import { useCourseActions } from '../api';
import { itemTitle } from '../text';
import { ItemFacts } from './ItemFacts';
import { AddActivityForm, AddAssessmentForm, EditItemForm, SELECT } from './ItemForms';

function ModuleForm({
  initial,
  pending,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: { title: string; description: string };
  pending: boolean;
  error: unknown;
  submitLabel: string;
  onSubmit: (value: { title: string; description: string }) => void;
  onCancel?: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({ title, description });
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <TextField
        label={t('courses.content.moduleTitle')}
        value={title}
        required
        maxLength={200}
        error={apiFieldError(error, 'title')}
        onChange={(event) => setTitle(event.target.value)}
      />
      <label className="block text-sm font-medium">
        {t('courses.content.moduleDescription')}
        <textarea
          className={`${SELECT} min-h-16`}
          value={description}
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || title.trim() === ''}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel}>
            {t('courses.common.cancel')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function ItemRow({
  course,
  item,
  index,
  count,
}: {
  course: CourseDetail;
  item: CourseItem;
  index: number;
  count: number;
}) {
  const t = useT();
  const locale = useLocale();
  const { updateItem, deleteItem } = useCourseActions(course.id);
  const [editing, setEditing] = useState(false);
  const title = itemTitle(item, locale);
  const move = (position: number) => updateItem.mutate({ itemId: item.id, body: { position } });
  return (
    <li className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h4 className="font-semibold">{title}</h4>
          <ItemFacts item={item} groups={course.groups} />
          {item.notes ? <p className="text-sm">{item.notes}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-start gap-2">
          <Button
            variant="ghost"
            disabled={index === 0 || updateItem.isPending}
            aria-label={`${t('courses.content.moveUp')}: ${title}`}
            onClick={() => move(index - 1)}
          >
            ↑
          </Button>
          <Button
            variant="ghost"
            disabled={index === count - 1 || updateItem.isPending}
            aria-label={`${t('courses.content.moveDown')}: ${title}`}
            onClick={() => move(index + 1)}
          >
            ↓
          </Button>
          <Button
            variant="secondary"
            aria-label={`${t('courses.content.editItem')}: ${title}`}
            onClick={() => setEditing(!editing)}
          >
            {t('courses.common.edit')}
          </Button>
          <ConfirmButton
            label={t('courses.common.delete')}
            accessibleLabel={`${t('courses.content.deleteItem')}: ${title}`}
            warning={t('courses.content.deleteItemConfirm')}
            variant="danger"
            pending={deleteItem.isPending}
            onConfirm={() => deleteItem.mutate(item.id)}
          />
        </div>
      </div>
      {updateItem.isError && !editing ? (
        <Alert tone="error">{describeError(updateItem.error, t)}</Alert>
      ) : null}
      {deleteItem.isError ? <Alert tone="error">{describeError(deleteItem.error, t)}</Alert> : null}
      {editing ? (
        <EditItemForm course={course} item={item} onDone={() => setEditing(false)} />
      ) : null}
    </li>
  );
}

function ModuleEditor({
  course,
  module,
  index,
  count,
}: {
  course: CourseDetail;
  module: CourseModule;
  index: number;
  count: number;
}) {
  const t = useT();
  const { updateModule, deleteModule } = useCourseActions(course.id);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<'activity' | 'assessment' | null>(null);
  const move = (position: number) => updateModule.mutate({ moduleId: module.id, position });

  return (
    <section
      aria-labelledby={`module-${module.id}`}
      className="space-y-4 rounded-2xl border border-border p-4"
    >
      {editing ? (
        <ModuleForm
          initial={{ title: module.title, description: module.description }}
          pending={updateModule.isPending}
          error={updateModule.error}
          submitLabel={t('courses.common.save')}
          onCancel={() => setEditing(false)}
          onSubmit={(value) =>
            updateModule.mutate(
              { moduleId: module.id, ...value },
              { onSuccess: () => setEditing(false) },
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h3 id={`module-${module.id}`} className="text-lg font-semibold">
              {module.title}
            </h3>
            {module.description ? (
              <p className="text-sm text-fg-muted">{module.description}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-start gap-2">
            <Button
              variant="ghost"
              disabled={index === 0 || updateModule.isPending}
              aria-label={`${t('courses.content.moveUp')}: ${module.title}`}
              onClick={() => move(index - 1)}
            >
              ↑
            </Button>
            <Button
              variant="ghost"
              disabled={index === count - 1 || updateModule.isPending}
              aria-label={`${t('courses.content.moveDown')}: ${module.title}`}
              onClick={() => move(index + 1)}
            >
              ↓
            </Button>
            <Button
              variant="secondary"
              aria-label={`${t('courses.common.edit')}: ${module.title}`}
              onClick={() => setEditing(true)}
            >
              {t('courses.common.edit')}
            </Button>
            <ConfirmButton
              label={t('courses.common.delete')}
              accessibleLabel={`${t('courses.content.deleteModule')}: ${module.title}`}
              warning={t('courses.content.deleteModuleConfirm')}
              variant="danger"
              pending={deleteModule.isPending}
              onConfirm={() => deleteModule.mutate(module.id)}
            />
          </div>
        </div>
      )}
      {deleteModule.isError ? (
        <Alert tone="error">{describeError(deleteModule.error, t)}</Alert>
      ) : null}
      {module.items.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('courses.content.moduleEmpty')}</p>
      ) : (
        <ul className="space-y-3">
          {module.items.map((item, itemIndex) => (
            <ItemRow
              key={item.id}
              course={course}
              item={item}
              index={itemIndex}
              count={module.items.length}
            />
          ))}
        </ul>
      )}
      {adding === 'activity' ? (
        <AddActivityForm course={course} module={module} onDone={() => setAdding(null)} />
      ) : null}
      {adding === 'assessment' ? (
        <AddAssessmentForm course={course} module={module} onDone={() => setAdding(null)} />
      ) : null}
      {adding === null ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            aria-label={`${t('courses.content.addActivity')}: ${module.title}`}
            onClick={() => setAdding('activity')}
          >
            {t('courses.content.addActivity')}
          </Button>
          <Button
            variant="secondary"
            aria-label={`${t('courses.content.addAssessment')}: ${module.title}`}
            onClick={() => setAdding('assessment')}
          >
            {t('courses.content.addAssessment')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** Pestaña «Contenido» del docente: módulos y elementos del curso. */
export function CourseContent({ course }: { course: CourseDetail }) {
  const t = useT();
  const { createModule } = useCourseActions(course.id);
  const [formKey, setFormKey] = useState(0);
  return (
    <div className="space-y-6">
      {course.status === 'DRAFT' ? <Alert tone="info">{t('courses.course.draft')}</Alert> : null}
      <p className="text-sm text-fg-muted">{t('courses.content.integrity')}</p>
      {course.modules.length === 0 ? (
        <p className="text-fg-muted">{t('courses.course.empty')}</p>
      ) : null}
      {course.modules.map((module, index) => (
        <ModuleEditor
          key={module.id}
          course={course}
          module={module}
          index={index}
          count={course.modules.length}
        />
      ))}
      <section className="space-y-3 rounded-2xl border border-dashed border-border p-4">
        <h3 className="text-lg font-semibold">{t('courses.content.addModule')}</h3>
        <ModuleForm
          key={formKey}
          initial={{ title: '', description: '' }}
          pending={createModule.isPending}
          error={createModule.error}
          submitLabel={t('courses.content.addModule')}
          onSubmit={(value) =>
            createModule.mutate(value, { onSuccess: () => setFormKey((key) => key + 1) })
          }
        />
        {createModule.isError && !apiFieldError(createModule.error, 'title') ? (
          <Alert tone="error">{describeError(createModule.error, t)}</Alert>
        ) : null}
      </section>
    </div>
  );
}
