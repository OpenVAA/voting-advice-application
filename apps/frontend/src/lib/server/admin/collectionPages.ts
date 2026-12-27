/**
 * What the pages of a described collection do on the server: read the list and one row, and create, save and delete a row. Each function takes the description and the admin writer of the request, whose project is the adapter's and never one the browser names; none takes a request, so any server code can use them. The caller runs the admin gate first, as `adminFormAction` does.
 *
 * Every form action answers a fixed code, and a failed call is logged by its name alone:
 *
 * - `createRow`: `{ type: 'created', id, code }`, the code null but for a contestant invited by one, `fail(422, { type: 'invalid', errors, values })`, `fail(422, { type: 'refused', reason: 'invalid' })` for a value the database does not take, or with `parent-required`, `shape` or `mode` for a contestant's nomination or invitation, or with `contestant-limit` for a contestant past the number the project may have, 403 or 500.
 * - `saveRow`: `{ type: 'saved', version }`, `fail(409, { type: 'changed', current })` for a row written since it was read, the two 422s of `createRow`, `fail(404, { type: 'refused', reason: 'not-found' })`, 400 without a version, 403 or 500.
 *   A save of the electoral structure or of a faction's organization also answers `fail(422, { type: 'refused', reason: 'nominations', nominations })` when stored nominations contradict it. A save of an entity takes its image and answers too, as `parseEntityForm` reads them, and answers `fail(422, { type: 'refused', reason: 'storage-full' })` when there is no room for a file.
 * - `previewDelete`: `{ type: 'deletion', deletion }`, or the 404, 403 or 500 of `deleteRow`.
 * - `deleteRow`: `{ type: 'deleted' }`, `fail(422, { type: 'deleteRefused', reason: 'inUse' })`, `fail(409, { type: 'deleteRefused', reason: 'changed' })` when the delete would do anything else than was shown, `fail(404, { type: 'refused', reason: 'not-found' })`, 403 or 500.
 */

import { log } from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { error, fail } from '@sveltejs/kit';
import { editsAnswers } from '#lib/admin/collections/collectionDescription.ts';
import { changedColumns, newRowColumns, parseCollectionForm } from '#lib/admin/collections/collectionForm.ts';
import { collectionListPage } from '#lib/admin/collections/collectionListPage.ts';
import { answerImageName } from '#lib/admin/collections/entityForm.ts';
import { confirmedUnderAll } from '#lib/admin/nominations/labels.ts';
import { RowDeletionSchema } from '#lib/api/adminWriter.ts';
import { getLocale, t } from '#lib/i18n/index.ts';
import { badInput, forbidden, internalError } from './actionFailures';
import { parseEntityForm } from './entityForm';
import { jsonFieldOf, versionOf } from './formFields';
import type { GrantPermission, LocalizedString } from '@openvaa/app-shared';
import type { ReferenceNames } from '#lib/admin/collections/cellText.ts';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type {
  CollectionFormError,
  CollectionFormValues,
  ContradictingNominations
} from '#lib/admin/collections/collectionForm.ts';
import type {
  CollectionEditorData,
  EntityEditorData
} from '#lib/admin/collections/components/CollectionEditor.type.ts';
import type { CollectionListData } from '#lib/admin/collections/components/CollectionPage.type.ts';
import type {
  CollectionRow,
  createAdminWriter,
  CreateCollectionRowOutcome,
  CreateContestantOutcome,
  EntityTable,
  NominationsRefusal
} from '#lib/api/adminWriter.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

/** The writer's methods over collections. */
export type CollectionWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'listCollectionRows'
  | 'getCollectionRow'
  | 'createCollectionRow'
  | 'saveCollectionRow'
  | 'deleteCollectionRow'
  | 'getRowDeletion'
  | 'getVoterVisibility'
  | 'getNominationPanel'
  | 'storedImageUrl'
  | 'listNominationNames'
  | 'getProjectName'
>;

/** Reads the project's questions, for the editor of an entity that answers them. */
export type QuestionReader = () => Promise<DPDataType['questions']>;

/** Whether the parent load admits the user, and the user's permissions on the project, null when they could not be read; the database then decides. */
export type PageAccess = { admitted: boolean; permissions?: ReadonlyArray<GrantPermission> | null };

/**
 * Load one page of a collection's list.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param params - The search parameters of the address.
 */
export async function loadCollectionList(
  collection: AdminCollection,
  writer: CollectionWriter,
  access: PageAccess,
  params: URLSearchParams
): Promise<CollectionListData> {
  const query = collection.query.parse(params);
  if (!mayRead(access, collection.permission)) return { query, page: null, error: false };
  const [rows, names] = await Promise.all([
    writer.listCollectionRows(collection.name, collection.listColumns),
    readReferenceNames(collection, writer)
  ]);
  if (rows.type !== 'success' || !names) return { query, page: null, error: true };
  const page = collectionListPage(collection, rows.rows, query, { t, locale: getLocale(), names });
  return { query, page, error: false };
}

/**
 * Whether a page may be read. An unread list of permissions leaves it to the database.
 * @param access - See {@link PageAccess}.
 * @param permission - The permission the page needs.
 * @throws A 403 for an admitted user known to lack the permission.
 */
export function mayRead({ admitted, permissions }: PageAccess, permission: GrantPermission): boolean {
  if (admitted && permissions && !permissions.includes(permission)) error(403, t('error.403'));
  return admitted;
}

/**
 * Load the editor of a collection.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param id - The row; none for a new one.
 * @param readQuestions - See {@link QuestionReader}.
 * @throws A 404 for a row the project does not have or the admin cannot see, a 403 without the permission, a 500 for a failed read.
 */
export async function loadCollectionEditor(
  collection: AdminCollection,
  writer: CollectionWriter,
  access: PageAccess,
  id?: string,
  readQuestions?: QuestionReader
): Promise<CollectionEditorData> {
  if (!mayRead(access, collection.permission)) return { row: null, references: null, entity: null };
  const [read, references] = await Promise.all([
    id === undefined ? null : writer.getCollectionRow(collection.name, id, collection.rowColumns),
    readReferenceNames(collection, writer)
  ]);
  if (read?.type === 'not-found') error(404, t('error.404'));
  if (read?.type === 'failure' || !references) error(500, t('error.500'));
  const row = read?.row ?? null;
  return {
    row,
    references,
    entity: collection.entity ? await readEntity(collection, writer, row, readQuestions) : null
  };
}

/** What the editor of an entity is given besides the row. A failed read is a 500. */
async function readEntity(
  { name, entity }: AdminCollection,
  writer: CollectionWriter,
  row: CollectionRow | null,
  readQuestions?: QuestionReader
): Promise<EntityEditorData> {
  const answered = row && editsAnswers(entity!) && readQuestions;
  const [visibility, panel, questions] = await Promise.all([
    writer.getVoterVisibility(name as EntityTable, row?.id),
    row && entity!.type !== ENTITY_TYPE.Candidate ? writer.getNominationPanel(entity!.type, row.id) : null,
    answered
      ? readQuestions().catch(() => {
          log.error(`${logPrefix({ name })} The questions could not be read.`, { call: 'editor.questions' });
          return undefined;
        })
      : null
  ]);
  if (visibility.type !== 'success' || (panel && panel.type !== 'success') || questions === undefined)
    error(500, t('error.500'));
  const images: Array<[string, unknown]> = [
    ['image', row?.image],
    ...Object.entries((row?.answers ?? {}) as Record<string, { value?: unknown } | null>).map(
      ([questionId, answer]): [string, unknown] => [answerImageName(questionId), answer?.value]
    )
  ];
  return {
    visibility: visibility.visibility,
    confirmedUnder: confirmedUnderAll(panel?.nominations ?? []),
    questions,
    imageUrls: Object.fromEntries(
      images.flatMap(([input, stored]) => {
        const url = writer.storedImageUrl(stored);
        return url ? [[input, url]] : [];
      })
    )
  };
}

/** The prefix of every record a collection's pages log. */
export function logPrefix({ name }: { name: string }): string {
  return `[Admin App ${name}]`;
}

/**
 * Create a row from the posted editor form.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param form - The posted form.
 * @param locales - The project's locales, the default first.
 * @param create - Writes the row from its columns, for one that is created with more than its columns. @default the writer's `createCollectionRow`
 */
export async function createRow(
  collection: AdminCollection,
  writer: CollectionWriter,
  form: FormData,
  locales: ReadonlyArray<string>,
  create: (columns: Record<string, unknown>) => Promise<CreateCollectionRowOutcome | CreateContestantOutcome> = (
    columns
  ) => writer.createCollectionRow(collection.name, columns)
) {
  const names = await readReferenceNames(collection, writer);
  if (!names) return internalError(logPrefix(collection), 'create.read');
  const parsed = parseCollectionForm(collection, form, { locales, references: idsOf(names) });
  if (parsed.type === 'invalid') return invalid(parsed.errors, parsed.values);

  // A generated external id that is taken is drawn again, once.
  for (let attempt = 1; ; attempt++) {
    const outcome = await create(newRowColumns(collection, parsed, locales));
    switch (outcome.type) {
      case 'created':
        return { type: 'created' as const, id: outcome.id, code: 'code' in outcome ? outcome.code : null };
      case 'duplicate':
        if (parsed.externalId) return invalid([{ field: 'external_id', code: 'duplicateExternalId' }], parsed.values);
        if (attempt > 1) return internalError(logPrefix(collection), 'create.externalId');
        break;
      case 'forbidden':
        return forbidden();
      case 'invalid':
        return refusedValue();
      case 'parent-required':
      case 'parent-unconfirmed':
      case 'shape':
      case 'mode':
      case 'contestant-limit':
        return fail(422, { type: 'refused' as const, reason: outcome.type });
      case 'failure':
        return internalError(logPrefix(collection), 'create.write');
    }
  }
}

/**
 * Save a row from the posted editor form, over the version the form was loaded with. Only the columns the form changes are written.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param form - The posted form, whose `expectedVersion` is the version.
 * @param id - The row.
 * @param locales - The project's locales, the default first.
 */
export async function saveRow(
  collection: AdminCollection,
  writer: CollectionWriter,
  form: FormData,
  id: string,
  locales: ReadonlyArray<string>
) {
  const expectedVersion = versionOf(form);
  if (!expectedVersion) return badInput();
  const [stored, names] = await Promise.all([
    writer.getCollectionRow(collection.name, id, collection.rowColumns),
    readReferenceNames(collection, writer)
  ]);
  if (stored.type === 'not-found') return notFound();
  if (stored.type !== 'success' || !names) return internalError(logPrefix(collection), 'save.read');

  const parsed = parseCollectionForm(collection, form, { locales, references: idsOf(names) });
  const parts = parseEntityForm(collection, form);
  if (!parts) return badInput();
  const errors = [...(parsed.type === 'invalid' ? parsed.errors : []), ...parts.errors];
  if (parsed.type === 'invalid' || errors.length > 0) return invalid(errors, parsed.values);
  if (stored.row.updated_at !== expectedVersion) return changed(stored.row);
  const changes = { ...changedColumns(collection, stored.row, parsed, locales), ...parts.changes };
  if (Object.keys(changes).length === 0 && Object.keys(parts.files).length === 0)
    return { type: 'saved' as const, version: stored.row.updated_at };

  const outcome = await writer.saveCollectionRow(collection.name, id, changes, expectedVersion, parts.files);
  switch (outcome.type) {
    case 'saved':
      return { type: 'saved' as const, version: outcome.version };
    case 'changed': {
      const current = await writer.getCollectionRow(collection.name, id, collection.rowColumns);
      if (current.type === 'not-found') return notFound();
      return current.type === 'success' ? changed(current.row) : internalError(logPrefix(collection), 'save.reread');
    }
    case 'duplicate':
      return invalid([{ field: 'external_id', code: 'duplicateExternalId' }], parsed.values);
    case 'cycle':
      return invalid([{ field: 'parent', code: 'cycle' }], parsed.values);
    case 'nominations':
      return fail(422, {
        type: 'refused' as const,
        reason: 'nominations' as const,
        nominations: await contradictingNominations(writer, outcome)
      });
    case 'storage-full':
      return fail(422, { type: 'refused' as const, reason: 'storage-full' as const });
    case 'forbidden':
      return forbidden();
    case 'invalid':
      return refusedValue();
    case 'failure':
      return internalError(logPrefix(collection), 'save.write');
  }
}

/**
 * Tell what deleting a row does.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param id - The row.
 */
export async function previewDelete(collection: AdminCollection, writer: CollectionWriter, id: string) {
  const outcome = await writer.getRowDeletion(collection.name, id);
  switch (outcome.type) {
    case 'success':
      return { type: 'deletion' as const, deletion: outcome.deletion };
    case 'not-found':
      return notFound();
    case 'forbidden':
      return forbidden();
    case 'failure':
      return internalError(logPrefix(collection), 'delete.preview');
  }
}

/**
 * Delete a row, as it was shown. The database decides whether it may go: a row that others depend on is refused, and so is a delete that does anything else than was shown.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param form - The posted form, whose `expected` holds the JSON of what the preview showed.
 * @param id - The row.
 */
export async function deleteRow(collection: AdminCollection, writer: CollectionWriter, form: FormData, id: string) {
  const expected = jsonFieldOf(form.get('expected'), RowDeletionSchema);
  if (!expected) return badInput();
  const outcome = await writer.deleteCollectionRow(collection.name, id, expected);
  switch (outcome.type) {
    case 'changed':
      return fail(409, { type: 'deleteRefused' as const, reason: 'changed' as const });
    case 'deleted':
      return { type: 'deleted' as const };
    case 'inUse':
      return fail(422, { type: 'deleteRefused' as const, reason: 'inUse' as const });
    case 'not-found':
      return notFound();
    case 'forbidden':
      return forbidden();
    case 'failure':
      return internalError(logPrefix(collection), 'delete');
  }
}

/** The name of every row a collection's list and editor refer to, or null when one of the reads failed. */
async function readReferenceNames(
  { references }: AdminCollection,
  writer: CollectionWriter
): Promise<ReferenceNames | null> {
  const reads = await Promise.all(
    references.map(async (name) => [name, await writer.listCollectionRows(name, ['name'])] as const)
  );
  const names: Record<string, ReferenceNames[string]> = {};
  for (const [name, outcome] of reads) {
    if (outcome.type !== 'success') return null;
    names[name] = Object.fromEntries(outcome.rows.map((row) => [row.id, row.name as LocalizedString | null]));
  }
  return names;
}

/** Who the nominations that contradict a save nominate; when they cannot be read, only how many there are. */
async function contradictingNominations(
  writer: CollectionWriter,
  { total, ids }: NominationsRefusal
): Promise<ContradictingNominations> {
  const read = ids.length > 0 ? await writer.listNominationNames(ids) : undefined;
  return { total, items: read?.type === 'success' ? read.nominations : [] };
}

/** The ids of the rows that names were read of, by collection. */
function idsOf(names: ReferenceNames): Record<string, ReadonlySet<string>> {
  return Object.fromEntries(Object.entries(names).map(([name, own]) => [name, new Set(Object.keys(own))]));
}

/** A 422 for a form with errors. */
function invalid(errors: Array<CollectionFormError>, values: CollectionFormValues) {
  return fail(422, { type: 'invalid' as const, errors, values });
}

/** A 409 for a row written since the page read it, with the row as it now is. */
function changed(current: CollectionRow) {
  return fail(409, { type: 'changed' as const, current });
}

/** A 422 for a value that passes the form's checks and that the database does not take. */
function refusedValue() {
  return fail(422, { type: 'refused' as const, reason: 'invalid' as const });
}

/** A 404 for a row the project does not have or the admin cannot see. */
function notFound() {
  return fail(404, { type: 'refused' as const, reason: 'not-found' as const });
}
