/**
 * What the pages of a described collection do on the server: read the list and one row, create, save and delete a row, and export and import. Each function takes the description and the admin writer of the request, whose project is the adapter's and never one the browser names; none takes a request, so any server code can use them. The caller runs the admin gate first, as `adminFormAction` does.
 *
 * Every form action answers a fixed code, and a failed call is logged by its name alone:
 *
 * - `createRow`: `{ type: 'created', id }`, `fail(422, { type: 'invalid', errors, values })`, `fail(422, { type: 'refused', reason: 'invalid' })` for a value the database does not take, 403 or 500.
 * - `saveRow`: `{ type: 'saved', version }`, `fail(409, { type: 'changed', current })` for a row written since it was read, the two 422s of `createRow`, `fail(404, { type: 'refused', reason: 'not-found' })`, 400 without a version, 403 or 500.
 *   A save of the electoral structure also answers `fail(422, { type: 'refused', reason: 'nominations', nominations })` when stored nominations contradict it.
 * - `previewDelete`: `{ type: 'deletion', deletion }`, or a refusal as `deleteRow` gives it.
 * - `deleteRow`: `{ type: 'deleted' }`, `fail(422, { type: 'refused', reason: 'inUse' })`, `fail(409, { type: 'refused', reason: 'changed' })` when the delete would do anything else than was shown, `fail(404, { type: 'refused', reason: 'not-found' })`, 403 or 500.
 * - `exportRows`: `{ type: 'exported', … }`, `fail(422, { type: 'refusedRows', items })` or 500.
 * - `checkImport`: `{ type: 'checked', stored }`, `fail(400, { type: 'invalid' })`, `fail(422, { type: 'refusedRows', items })` or 500.
 * - `commitImport`: `{ type: 'imported', created, updated }`, a refusal of `planRefusal`, `fail(422, { type: 'refusedInvalid' | 'cycle' | 'nominations' })`, or a refusal as the check gives it.
 */

import { collectionsOf, interchangeFromStoredRows, withUnservedText } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { z } from 'zod';
import { columnOf } from '#lib/admin/collections/collectionDescription.ts';
import { changedColumns, newRowColumns, parseCollectionForm } from '#lib/admin/collections/collectionForm.ts';
import { collectionListPage } from '#lib/admin/collections/collectionPage.ts';
import { isStructureTable, StructureDeletionSchema } from '#lib/api/adminWriter.ts';
import { getLocale, t } from '#lib/i18n/index.ts';
import { badInput, failed, forbidden, internalError } from './actionFailures';
import {
  ConfirmedIdsSchema,
  externalIdLookup,
  idToExternalId,
  planRefusal,
  refusedRows,
  refusedRowsOf,
  rowVersionsSchema,
  stale
} from './collectionImport';
import { jsonFieldOf, versionOf } from './formFields';
import type {
  AnyImportPatch,
  GrantPermission,
  LocalizedString,
  StoredInterchangeRow,
  StoredUnservedText
} from '@openvaa/app-shared';
import type { ReferenceNames } from '#lib/admin/collections/cellText.ts';
import type { AdminCollection, CollectionQuery } from '#lib/admin/collections/collectionDescription.ts';
import type {
  CollectionFormError,
  CollectionFormValues,
  ContradictingNominations
} from '#lib/admin/collections/collectionForm.ts';
import type { CollectionListPage } from '#lib/admin/collections/collectionPage.ts';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type {
  CheckedReply,
  ExportedReply,
  ImportCommit,
  ImportedReply,
  ImportStoredRows,
  RefusedRow
} from '#lib/admin/collections/import/importPlan.type.ts';
import type {
  CollectionRow,
  CollectionTable,
  createAdminWriter,
  DeleteStructureRowOutcome,
  NominationsRefusal,
  StructureTable
} from '#lib/api/adminWriter.ts';

/** The writer's methods over collections. */
export type CollectionWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'listCollectionRows'
  | 'getCollectionRow'
  | 'createCollectionRow'
  | 'saveCollectionRow'
  | 'deleteCollectionRow'
  | 'getStructureDeletion'
  | 'deleteStructureRow'
  | 'listNominationNames'
  | 'getProjectName'
>;

/** What a list page loads. `page` is null when nothing was read, `error` true when a read failed. */
export type CollectionListData = { query: CollectionQuery; page: CollectionListPage | null; error: boolean };

/** What an editor page loads: the row, null for a new one, and the rows its fields can refer to, or null when nothing was read. */
export type CollectionEditorData = { row: CollectionRow | null; references: ReferenceNames | null };

/** Whether the parent load admits the user, and the user's permissions on the project, null when they could not be read; the database then decides. */
export type PageAccess = { admitted: boolean; permissions?: ReadonlyArray<GrantPermission> | null };

/** What writes an import's commit, in one transaction. */
export type CommitWriter = (
  commit: ImportCommit
) => Promise<
  | { type: 'imported'; created: number; updated: number }
  | { type: 'changed' | 'invalid' | 'cycle' | 'nominations' | 'forbidden' | 'failure' }
>;

/** The body of a check. */
function checkSchema({ format }: CollectionTransfer) {
  return z.strictObject({ patch: format.importSchema });
}

/** The body of a commit. */
function commitSchema({ format }: CollectionTransfer) {
  return z.strictObject({
    patch: format.importSchema,
    versions: rowVersionsSchema(format),
    confirmed: ConfirmedIdsSchema
  });
}

/** The prefix of every record a collection's pages log. */
function logPrefix({ name }: Pick<AdminCollection, 'name'>): string {
  return `[Admin App ${name}]`;
}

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
  if (!access.admitted) return { query, page: null, error: false };
  requirePermission(collection, access);
  const [rows, names] = await Promise.all([
    writer.listCollectionRows(collection.name, collection.rowColumns),
    readReferenceNames(collection, writer)
  ]);
  if (rows.type !== 'success' || !names) return { query, page: null, error: true };
  const page = collectionListPage(collection, rows.rows, query, { t, locale: getLocale(), names });
  return { query, page, error: false };
}

/**
 * Load the editor of a collection.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param id - The row; none for a new one.
 * @throws A 404 for a row the project does not have or the admin cannot see, a 403 without the permission, a 500 for a failed read.
 */
export async function loadCollectionEditor(
  collection: AdminCollection,
  writer: CollectionWriter,
  access: PageAccess,
  id?: string
): Promise<CollectionEditorData> {
  if (!access.admitted) return { row: null, references: null };
  requirePermission(collection, access);
  const [read, references] = await Promise.all([
    id === undefined ? null : writer.getCollectionRow(collection.name, id, collection.rowColumns),
    readReferenceNames(collection, writer)
  ]);
  if (read?.type === 'not-found') error(404, t('error.404'));
  if (read?.type === 'failure' || !references) error(500, t('error.500'));
  return { row: read?.row ?? null, references };
}

/**
 * Create a row from the posted editor form.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param form - The posted form.
 * @param locales - The project's locales, the default first.
 */
export async function createRow(
  collection: AdminCollection,
  writer: CollectionWriter,
  form: FormData,
  locales: ReadonlyArray<string>
) {
  const names = await readReferenceNames(collection, writer);
  if (!names) return internalError(logPrefix(collection), 'create.read');
  const parsed = parseCollectionForm(collection, form, { locales, references: idsOf(names) });
  if (parsed.type === 'invalid') return invalid(parsed.errors, parsed.values);

  // A generated external id that is taken is drawn again, once.
  for (let attempt = 1; ; attempt++) {
    const outcome = await writer.createCollectionRow(collection.name, newRowColumns(collection, parsed, locales));
    switch (outcome.type) {
      case 'created':
        return { type: 'created' as const, id: outcome.id };
      case 'duplicate':
        if (parsed.externalId) return invalid([{ field: 'external_id', code: 'duplicateExternalId' }], parsed.values);
        if (attempt > 1) return internalError(logPrefix(collection), 'create.externalId');
        break;
      case 'forbidden':
        return forbidden();
      case 'invalid':
        return refusedValue();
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
  if (parsed.type === 'invalid') return invalid(parsed.errors, parsed.values);
  if (stored.row.updated_at !== expectedVersion) return changed(stored.row);
  const changes = changedColumns(collection, stored.row, parsed, locales);
  if (Object.keys(changes).length === 0) return { type: 'saved' as const, version: stored.row.updated_at };

  const outcome = await writer.saveCollectionRow(collection.name, id, changes, expectedVersion);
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
    case 'forbidden':
      return forbidden();
    case 'invalid':
      return refusedValue();
    case 'failure':
      return internalError(logPrefix(collection), 'save.write');
  }
}

/**
 * Tell what deleting a row of the electoral structure does.
 * @param collection - The collection, whose description words the counts.
 * @param writer - The admin's writer.
 * @param id - The row.
 */
export async function previewDelete(collection: AdminCollection, writer: CollectionWriter, id: string) {
  const outcome = await writer.getStructureDeletion(structureTableOf(collection), id);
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
 * Delete a row. The database decides whether it may go: a row that others refer to is refused, and so is a previewed delete that does anything else than was shown.
 * @param collection - The collection.
 * @param writer - The admin's writer.
 * @param form - The posted form, whose `expected` holds the JSON of what the preview showed, for a collection whose deletes are previewed.
 * @param id - The row.
 */
export async function deleteRow(collection: AdminCollection, writer: CollectionWriter, form: FormData, id: string) {
  let outcome: DeleteStructureRowOutcome;
  if (collection.texts.deletion) {
    const expected = jsonFieldOf(form.get('expected'), StructureDeletionSchema);
    if (!expected) return badInput();
    outcome = await writer.deleteStructureRow(structureTableOf(collection), id, expected);
  } else outcome = await writer.deleteCollectionRow(collection.name, id);
  switch (outcome.type) {
    case 'changed':
      return fail(409, { type: 'refused' as const, reason: 'changed' as const });
    case 'deleted':
      return { type: 'deleted' as const };
    case 'notEmpty':
      return fail(422, { type: 'refused' as const, reason: 'inUse' as const });
    case 'not-found':
      return notFound();
    case 'forbidden':
      return forbidden();
    case 'failure':
      return internalError(logPrefix(collection), 'delete');
  }
}

/**
 * Export every row of a transfer's collections as one interchange document.
 * @param transfer - The transfer.
 * @param writer - The admin's writer.
 * @param locales - The project's locales: stored text in any other is left out and its locales reported.
 */
export async function exportRows(
  transfer: CollectionTransfer,
  writer: CollectionWriter,
  locales: ReadonlyArray<string>
) {
  const [read, projectName] = await Promise.all([readStored(transfer, writer, locales), writer.getProjectName()]);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(transferPrefix(transfer), 'export.read');
  return {
    type: 'exported',
    document: read.document,
    imageCount: read.imageCount,
    unservedLocales: [...(read.stored.unservedLocales ?? [])],
    projectName
  } satisfies ExportedReply;
}

/**
 * Check an import: answer the stored rows the browser plans it against.
 * @param transfer - The transfer.
 * @param writer - The admin's writer.
 * @param form - The posted form, whose `payload` holds the JSON of `{ patch }`.
 * @param locales - The project's locales, the default first.
 */
export async function checkImport(
  transfer: CollectionTransfer,
  writer: CollectionWriter,
  form: FormData,
  locales: ReadonlyArray<string>
) {
  if (!jsonFieldOf(form.get('payload'), checkSchema(transfer))) return fail(400, { type: 'invalid' as const });
  const read = await readStored(transfer, writer, locales);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(transferPrefix(transfer), 'check.read');
  return { type: 'checked', stored: read.stored } satisfies CheckedReply;
}

/**
 * Commit an import: plan it again on rows read now, compare the plan with what the admin previewed and confirmed, and write the server's own plan.
 * @param transfer - The transfer.
 * @param writer - The admin's writer.
 * @param form - The posted form, whose `payload` holds the JSON of `{ patch, versions, confirmed }`.
 * @param locales - The project's locales, the default first.
 * @param write - Writes the commit in one transaction.
 */
export async function commitImport(
  transfer: CollectionTransfer,
  writer: CollectionWriter,
  form: FormData,
  locales: ReadonlyArray<string>,
  write: CommitWriter
) {
  const payload = jsonFieldOf(form.get('payload'), commitSchema(transfer));
  if (!payload) return fail(400, { type: 'invalid' as const });
  const read = await readStored(transfer, writer, locales);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(transferPrefix(transfer), 'commit.read');

  const plan = transfer.plan({
    patch: payload.patch as AnyImportPatch,
    checked: { stored: read.stored },
    locales,
    defaultLocale: locales[0]
  });
  const refusal = planRefusal(plan, payload);
  if (refusal) return refusal;
  const commit = plan.commit!;
  const outcome = await write({
    ...commit,
    items: withUnservedText(transfer.format, commit.items, read.unservedText, locales[0])
  });
  switch (outcome.type) {
    case 'imported':
      return { type: 'imported', created: outcome.created, updated: outcome.updated } satisfies ImportedReply;
    case 'changed':
      return stale(0);
    case 'invalid':
      return fail(422, { type: 'refusedInvalid' as const });
    case 'cycle':
    case 'nominations':
      return fail(422, { type: outcome.type });
    case 'forbidden':
      return forbidden();
    case 'failure':
      return failed(transferPrefix(transfer), 'commit.write');
  }
}

/** The stored rows of a transfer, as a document and as an import is planned against them. */
type StoredRead =
  | {
      type: 'success';
      document: object;
      stored: ImportStoredRows;
      unservedText: StoredUnservedText;
      imageCount: number;
    }
  | { type: 'refusedRows'; items: Array<RefusedRow> }
  | { type: 'failure' };

/** Read every row of a transfer's collections, and the external ids of the rows they refer to elsewhere. */
async function readStored(
  { format }: CollectionTransfer,
  writer: CollectionWriter,
  locales: ReadonlyArray<string>
): Promise<StoredRead> {
  const collections = collectionsOf(format);
  const own = new Set<string>(collections.map(([name]) => name));
  const outside = new Set(
    collections.flatMap(([, { fields }]) => Object.values(fields).flatMap(({ reference }) => reference?.to ?? []))
  ).difference(own);
  const reads = await Promise.all([
    ...collections.map(async ([name, collection]) => {
      const columns = [...Object.keys(collection.fields).map((key) => columnOf(collection, key)), 'image'];
      return [name, await writer.listCollectionRows(name as CollectionTable, columns)] as const;
    }),
    ...[...outside].map(async (name) => [name, await writer.listCollectionRows(name as CollectionTable, [])] as const)
  ]);
  const rows: Record<string, Array<CollectionRow>> = {};
  for (const [name, outcome] of reads) {
    if (outcome.type !== 'success') return { type: 'failure' };
    rows[name] = outcome.rows;
  }

  const read = interchangeFromStoredRows(format, {
    rows: Object.fromEntries(collections.map(([name, { key }]) => [key, rows[name] as Array<StoredInterchangeRow>])),
    externalIds: Object.fromEntries([...outside].map((name) => [name, idToExternalId(rows[name])])),
    locales,
    unservedLocales: 'drop'
  });
  if (!read.success) return { type: 'refusedRows', items: refusedRowsOf(format, read.issues, rows) };
  const document = read.data as unknown as Record<string, Array<Record<string, unknown>>>;
  return {
    type: 'success',
    document,
    stored: {
      items: Object.fromEntries(
        collections.map(([name]) => [
          name,
          document[name].map((item, index) => ({ item, updated_at: rows[name][index].updated_at }))
        ])
      ),
      references: Object.fromEntries([...outside].map((name) => [name, externalIdLookup(rows[name])])),
      unservedLocales: read.unservedLocales
    },
    unservedText: read.unservedText,
    imageCount: read.notices.filter(({ code }) => code === 'image_omitted').length
  };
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

/** The table of a collection whose deletes are previewed. */
function structureTableOf({ name }: AdminCollection): StructureTable {
  if (!isStructureTable(name)) throw new Error(`The deletes of ${name} cannot be previewed.`);
  return name;
}

/** The ids of the rows that names were read of, by collection. */
function idsOf(names: ReferenceNames): Record<string, ReadonlySet<string>> {
  return Object.fromEntries(Object.entries(names).map(([name, own]) => [name, new Set(Object.keys(own))]));
}

/** Refuse a page to a caller known to lack its permission. */
function requirePermission({ permission }: AdminCollection, { permissions }: PageAccess): void {
  if (permissions && !permissions.includes(permission)) error(403, t('error.403'));
}

/** The prefix of every record a transfer logs. */
function transferPrefix({ collections }: CollectionTransfer): string {
  return logPrefix(collections[0]);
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
