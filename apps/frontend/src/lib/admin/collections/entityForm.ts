import { isAcceptedImage, REMOVAL_SUFFIX, removalName } from '#lib/admin/imageUpload.ts';
import { editsAnswers } from './collectionDescription';
import type { z } from 'zod';
import type { EntityFiles } from '#lib/api/adminWriter.ts';
import type { AdminCollection } from './collectionDescription';
import type { CollectionFormError } from './collectionForm';

/**
 * What the editor of an entity holds besides its fields: its image in the file input `image`, its changed answers as the JSON of `answers` by question id, null for one that is removed, and each answer that is an image in the file input `answer.<question id>`. An input named as a file input with `.remove` after it removes the stored image.
 */

/** A changed answer, or null for one that is removed. The database checks the value against its question. */
export type EntityAnswerChange = { value: z.core.util.JSONType; info?: z.core.util.JSONType } | null;

/** What an entity's editor changes besides its fields. Anything left out is kept. */
export type EntityFormParts = {
  /** The entity's new image, or null to remove it. */
  image?: File | null;
  /** The changed answers by question id. */
  answers?: Record<string, EntityAnswerChange>;
  /** The new images of the questions answered with one, by question id; null removes one. */
  answerImages?: Record<string, File | null>;
};

/**
 * Read the image and the answers of an entity's editor form.
 * @param form - The form's fields.
 */
export function readEntityForm(form: FormData): EntityFormParts {
  const image = imageOf(form, 'image');
  const answers = form.get('answers');
  const questionIds = new Set(
    [...form.keys()]
      .filter((name) => name.startsWith(ANSWER_IMAGE_PREFIX))
      .map((name) => name.slice(ANSWER_IMAGE_PREFIX.length).replace(REMOVAL_SUFFIX, ''))
  );
  const answerImages = Object.fromEntries(
    [...questionIds].flatMap((id) => {
      const file = imageOf(form, answerImageName(id));
      return file === undefined ? [] : [[id, file]];
    })
  );
  return {
    ...(image !== undefined && { image }),
    ...(typeof answers === 'string' && { answers: JSON.parse(answers) as EntityFormParts['answers'] }),
    ...(Object.keys(answerImages).length > 0 && { answerImages })
  };
}

/** What a save writes of {@link EntityFormParts}: columns, and files to upload. */
export type CheckedEntityParts = {
  /** `image` as null when it is removed, and the changed `answers`. */
  changes: { image?: null; answers?: Record<string, EntityAnswerChange> };
  files: EntityFiles;
  /** One error per file that is not an accepted image. */
  errors: Array<CollectionFormError>;
};

/**
 * Check what an entity's editor changes besides its fields.
 * @param collection - The collection; nothing is taken for one that is not of entities, and no answers for one whose entities have none.
 * @param parts - See {@link EntityFormParts}.
 */
export function checkEntityParts(
  { entity }: AdminCollection,
  { image, answers = {}, answerImages = {} }: EntityFormParts
): CheckedEntityParts {
  const checked: CheckedEntityParts = { changes: {}, files: {}, errors: [] };
  if (!entity) return checked;

  if (image === null) checked.changes.image = null;
  else if (image && isAcceptedImage(image)) checked.files.image = image;
  else if (image) checked.errors.push({ field: 'image', code: 'invalidImage' });
  if (!editsAnswers(entity)) return checked;

  const changed = { ...answers };
  const files: Record<string, File> = {};
  for (const [id, file] of Object.entries(answerImages)) {
    if (file === null) changed[id] = null;
    else if (isAcceptedImage(file)) files[id] = file;
    else checked.errors.push({ field: answerImageName(id), code: 'invalidImage' });
  }
  if (Object.keys(changed).length > 0) checked.changes.answers = changed;
  if (Object.keys(files).length > 0) checked.files.answers = files;
  return checked;
}

/** The name an image that answers a question has in the editor of an entity. */
export function answerImageName(questionId: string): string {
  return `${ANSWER_IMAGE_PREFIX}${questionId}`;
}

const ANSWER_IMAGE_PREFIX = 'answer.';

/** What a file input holds: a file, null to remove the stored image, or undefined for no change. An input without a file gives an empty one without a name. */
function imageOf(form: FormData, name: string): File | null | undefined {
  const file = form.get(name);
  if (file instanceof File && (file.size > 0 || file.name !== '')) return file;
  return form.has(removalName(name)) ? null : undefined;
}
