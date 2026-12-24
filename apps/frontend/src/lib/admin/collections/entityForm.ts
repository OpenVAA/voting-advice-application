import { z } from 'zod';
import { isAcceptedImage } from '#lib/admin/imageUpload.ts';
import { textOf } from '#lib/admin/questions/formInputs.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { hasAnswers } from './collectionDescription';
import type { EntityFiles } from '#lib/api/adminWriter.ts';
import type { AdminCollection } from './collectionDescription';
import type { CollectionFormError } from './collectionForm';

/**
 * What the editor of an entity posts besides its fields, read on the server: its image as the file `image`, its changed answers as the JSON of `answers` by question id, null for one that is removed, and each answer that is an image as the file `answer.<question id>`. An input named as a file with `.remove` after it removes the stored image.
 */

/** The name an image that answers a question is posted under. */
export function answerImageName(questionId: string): string {
  return `${ANSWER_PREFIX}${questionId}`;
}

const ANSWER_PREFIX = 'answer.';

/** The name of the input that removes the stored image of a file input. */
export function removalName(name: string): string {
  return `${name}${REMOVAL_SUFFIX}`;
}

const REMOVAL_SUFFIX = '.remove';

/** The changed answers. The database checks each value against its question. */
const AnswersSchema = z.record(
  z.string().refine(isCanonicalUuid),
  z.strictObject({ value: z.json(), info: z.json().optional() }).nullable()
);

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
  if (!hasAnswers(entity)) return parts;

  const posted = answersOf(form);
  if (!posted) return null;
  const answers = { ...posted };
  const files: Record<string, File> = {};
  const questionIds = new Set(
    [...form.keys()]
      .filter((name) => name.startsWith(ANSWER_PREFIX))
      .map((name) => name.slice(ANSWER_PREFIX.length).replace(REMOVAL_SUFFIX, ''))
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

/** The changed answers as posted, or null when they are not what the editor sends. */
function answersOf(form: FormData): z.infer<typeof AnswersSchema> | null {
  const text = textOf(form.get('answers'));
  if (!text) return {};
  try {
    return AnswersSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** What a file input posts: a file, null to remove the stored image, or undefined for no change. A browser posts an input without a file as an empty one without a name. */
function imageOf(form: FormData, name: string): File | null | 'refused' | undefined {
  const file = form.get(name);
  if (file instanceof File && (file.size > 0 || file.name !== '')) return isAcceptedImage(file) ? file : 'refused';
  return form.has(removalName(name)) ? null : undefined;
}
