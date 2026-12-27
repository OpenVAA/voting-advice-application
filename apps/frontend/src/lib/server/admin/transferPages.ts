/**
 * What an export and import does on the server: export every row, check an import and commit it. As in `collectionPages.ts`, each function takes the description and the admin writer of the request and none takes a request, the caller runs the admin gate first, and a failed call is logged by its name alone.
 *
 * Every form action answers a fixed code:
 *
 * - `exportRows`: `{ type: 'exported', … }`, `fail(422, { type: 'refusedRows', items })` or 500.
 * - `checkImport`: `{ type: 'checked', stored }`, `fail(400, { type: 'invalid' })`, `fail(422, { type: 'refusedRows', items })` or 500.
 * - `commitImport`: `{ type: 'imported', created, updated }` with what the write adds, a refusal of `planRefusal`, `fail(422, { type: 'refusedInvalid' | 'refusedAnswers' | 'refusedIncomplete' | 'cycle' | 'nominations' | 'parent-unconfirmed' | 'contestant-limit' })`, or a refusal as the check gives it.
 */

import { withUnservedText } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { failed, forbidden } from './actionFailures';
import { ConfirmedIdsSchema, planRefusal, refusedRows, rowVersionsSchema, stale } from './collectionImport';
import { logPrefix } from './collectionPages';
import { jsonFieldOf } from './formFields';
import { readStoredRows } from './storedRows';
import type { AnyImportPatch } from '@openvaa/app-shared';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type {
  CheckedReply,
  ExportedReply,
  ImportCommit,
  ImportedReply
} from '#lib/admin/collections/import/importPlan.type.ts';
import type { CollectionWriter } from './collectionPages';
import type { StoredRead, StoredReader } from './storedRows';

/** What writes an import's commit, in one transaction. */
export type CommitWriter = (commit: ImportCommit) => Promise<
  | ImportedReply
  | {
      type:
        | 'changed'
        | 'invalid'
        | 'cycle'
        | 'nominations'
        | 'answersInvalidated'
        | 'incomplete'
        | 'parent-unconfirmed'
        | 'contestant-limit'
        | 'forbidden'
        | 'failure';
    }
>;

/**
 * Export every row of a transfer's collections as one interchange document.
 * @param transfer - The transfer.
 * @param writer - The admin's writer.
 * @param locales - The project's locales: stored text in any other is left out and its locales reported.
 * @param form - The posted form, whose `options` holds the JSON of the export options the admin chose; none for a transfer without options.
 * @param readRows - Reads the stored rows. @default the rows of the format's collections
 */
export async function exportRows(
  transfer: CollectionTransfer,
  writer: CollectionWriter,
  locales: ReadonlyArray<string>,
  form?: FormData,
  readRows: StoredReader = () => readStoredRows(transfer.format, writer, locales)
) {
  const options = jsonFieldOf(form?.get('options') ?? null, z.array(z.string()).max(MAX_EXPORT_OPTIONS)) ?? [];
  const [read, projectName] = await Promise.all([readRows({ options }), writer.getProjectName()]);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(transferPrefix(transfer), 'export.read');
  return {
    type: 'exported',
    document: read.document,
    imageCount: read.imageCount,
    unservedLocales: [...(read.stored.unservedLocales ?? [])],
    projectName,
    ...(read.pendingParents ? { pendingParents: read.pendingParents } : {}),
    ...(read.answersOmitted ? { answersOmitted: read.answersOmitted } : {})
  } satisfies ExportedReply;
}

/** More than the options any export offers. */
const MAX_EXPORT_OPTIONS = 20;

/** The prefix of every record a transfer logs. */
function transferPrefix({ fileSlug }: CollectionTransfer): string {
  return logPrefix({ name: fileSlug });
}

/**
 * Check an import: answer the stored rows the browser plans it against.
 * @param transfer - The transfer.
 * @param writer - The admin's writer.
 * @param form - The posted form, whose `payload` holds the JSON of `{ patch }`.
 * @param locales - The project's locales, the default first.
 * @param readRows - Reads the stored rows. @default the rows of the format's collections
 */
export async function checkImport(
  transfer: CollectionTransfer,
  writer: CollectionWriter,
  form: FormData,
  locales: ReadonlyArray<string>,
  readRows: StoredReader = () => readStoredRows(transfer.format, writer, locales)
) {
  const payload = jsonFieldOf(form.get('payload'), checkSchema(transfer));
  if (!payload) return fail(400, { type: 'invalid' as const });
  const read = await readRows({ patch: payload.patch as AnyImportPatch });
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(transferPrefix(transfer), 'check.read');
  return { type: 'checked', stored: read.stored } satisfies CheckedReply;
}

/** The body of a check. */
function checkSchema({ format }: CollectionTransfer) {
  return z.strictObject({ patch: format.importSchema });
}

/**
 * Commit an import: plan it again on rows read now, compare the plan with what the admin previewed and confirmed, and write the server's own plan.
 * @param transfer - The transfer.
 * @param writer - The admin's writer.
 * @param form - The posted form, whose `payload` holds the JSON of `{ patch, versions, confirmed, removeLinks? }`.
 * @param locales - The project's locales, the default first.
 * @param write - Writes the commit in one transaction.
 * @param readRows - Reads the stored rows. @default the rows of the format's collections
 */
export async function commitImport(
  transfer: CollectionTransfer,
  writer: CollectionWriter,
  form: FormData,
  locales: ReadonlyArray<string>,
  write: CommitWriter,
  readRows: StoredReader = () => readStoredRows(transfer.format, writer, locales)
) {
  const payload = jsonFieldOf(form.get('payload'), commitSchema(transfer));
  if (!payload) return fail(400, { type: 'invalid' as const });
  const patch = payload.patch as AnyImportPatch;
  const read = await readRows({ patch });
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(transferPrefix(transfer), 'commit.read');

  const plan = transfer.plan({
    patch,
    checked: { stored: read.stored },
    locales,
    defaultLocale: locales[0],
    removeLinks: payload.removeLinks
  });
  const refusal = planRefusal(plan, payload);
  if (refusal) return refusal;
  const outcome = await writePlan(transfer, plan.commit!, read, locales, write);
  switch (outcome.type) {
    case 'imported':
      return outcome.codes?.length ? { ...outcome, projectName: await writer.getProjectName() } : outcome;
    case 'changed':
      return stale(0);
    case 'invalid':
      return fail(422, { type: 'refusedInvalid' as const });
    case 'cycle':
    case 'nominations':
    case 'parent-unconfirmed':
    case 'contestant-limit':
      return fail(422, { type: outcome.type });
    case 'answersInvalidated':
      return fail(422, { type: 'refusedAnswers' as const });
    case 'incomplete':
      return fail(422, { type: 'refusedIncomplete' as const });
    case 'forbidden':
      return forbidden();
    case 'failure':
      return failed(transferPrefix(transfer), 'commit.write');
  }
}

/** The body of a commit. */
function commitSchema({ format }: CollectionTransfer) {
  return z.strictObject({
    patch: format.importSchema,
    versions: rowVersionsSchema(format),
    confirmed: ConfirmedIdsSchema,
    removeLinks: z.boolean().optional()
  });
}

/**
 * Write a plan's commit, with the stored text in locales the project does not serve kept in every value it replaces.
 * @param transfer - The transfer.
 * @param commit - The plan's commit.
 * @param read - The stored rows the plan was made against.
 * @param locales - The project's locales, the default first.
 * @param write - Writes the commit in one transaction.
 */
export function writePlan<TOutcome>(
  transfer: CollectionTransfer,
  commit: ImportCommit,
  { unservedText }: Pick<Extract<StoredRead, { type: 'success' }>, 'unservedText'>,
  locales: ReadonlyArray<string>,
  write: (commit: ImportCommit) => Promise<TOutcome>
): Promise<TOutcome> {
  return write({ ...commit, items: withUnservedText(transfer.format, commit.items, unservedText, locales[0]) });
}
