import { z } from 'zod';
import { editsAnswers } from '#lib/admin/collections/collectionDescription.ts';
import { ANSWER_IMAGE_PREFIX, answerImageName } from '#lib/admin/collections/entityForm.ts';
import { isAcceptedImage, REMOVAL_SUFFIX, removalName } from '#lib/admin/imageUpload.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { jsonFieldOf } from './formFields';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type { CollectionFormError } from '#lib/admin/collections/collectionForm.ts';
import type { EntityFiles } from '#lib/api/adminWriter.ts';

/**
 * What the editor of an entity posts besides its fields: its image as the file `image`, its changed answers as the JSON of `answers` by question id, null for one that is removed, and each answer that is an image as the file `answer.<question id>`. An input named as a file with `.remove` after it removes the stored image.
 */

/** What an entity's editor changes besides its fields. */
export type EntityFormParts = {
  /** `image` as null when it is removed, and the changed `answers`. */
  changes: { image?: null; answers?: z.infer<typeof AnswersSchema> };
  files: EntityFiles;
  errors: Array<CollectionFormError>;
};

/**
 * Read the image and the answers of a posted editor form.
 * @param collection - The collection; nothing is read for one that is not of entities.
 * @param form - The posted form.
 * @returns What changes, with one error per file that is not an accepted image; or null for a form the editor does not send.
 */
export function parseEntityForm({ entity }: AdminCollection, form: FormData): EntityFormParts | null {
  const parts: EntityFormParts = { changes: {}, files: {}, errors: [] };
  if (!entity) return parts;

  const image = imageOf(form, 'image');
  if (image === 'refused') parts.errors.push({ field: 'image', code: 'invalidImage' });
  else if (image === null) parts.changes.image = null;
  else if (image) parts.files.image = image;
  if (!editsAnswers(entity)) return parts;

  const posted = form.get('answers') ? jsonFieldOf(form.get('answers'), AnswersSchema) : {};
  if (!posted) return null;
  const answers = { ...posted };
  const files: Record<string, File> = {};
  const questionIds = new Set(
    [...form.keys()]
      .filter((name) => name.startsWith(ANSWER_IMAGE_PREFIX))
      .map((name) => name.slice(ANSWER_IMAGE_PREFIX.length).replace(REMOVAL_SUFFIX, ''))
  );
  for (const id of questionIds) {
    if (!isCanonicalUuid(id)) return null;
    const file = imageOf(form, answerImageName(id));
    if (file === 'refused') parts.errors.push({ field: answerImageName(id), code: 'invalidImage' });
    else if (file === null) answers[id] = null;
    else if (file) files[id] = file;
  }
  if (Object.keys(answers).length > 0) parts.changes.answers = answers;
  if (Object.keys(files).length > 0) parts.files.answers = files;
  return parts;
}

/** What a file input posts: a file, null to remove the stored image, or undefined for no change. A browser posts an input without a file as an empty one without a name. */
function imageOf(form: FormData, name: string): File | null | 'refused' | undefined {
  const file = form.get(name);
  if (file instanceof File && (file.size > 0 || file.name !== '')) return isAcceptedImage(file) ? file : 'refused';
  return form.has(removalName(name)) ? null : undefined;
}

/** The changed answers. The database checks each value against its question. */
const AnswersSchema = z.record(
  z.string().refine(isCanonicalUuid),
  z.strictObject({ value: z.json(), info: z.json().optional() }).nullable()
);
