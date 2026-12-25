/**
 * The loads and actions of a described collection's three pages, the list, the new row and one row, as each page's `+page.server.ts` exports them. They read the request and hand it to the functions of `collectionPages.ts`, whose answers they give, and a transfer's to those of `transferPages.ts`; every action runs the admin gate first, as `adminFormAction` does.
 *
 * A route that serves several collections gives a function from its parameters to the collection.
 */

import { redirect } from '@sveltejs/kit';
import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import {
  createRow,
  deleteRow,
  loadCollectionEditor,
  loadCollectionList,
  previewDelete,
  saveRow
} from './collectionPages';
import { adminFormAction } from './requireAdminAction';
import { checkImport, commitImport, exportRows } from './transferPages';
import type { RequestEvent, ServerLoadEvent } from '@sveltejs/kit';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type { ImportCommit } from '#lib/admin/collections/import/importPlan.type.ts';
import type { Route, RouteOptions } from '#lib/routes/index.ts';
import type { PageAccess } from './collectionPages';
import type { StoredReader } from './storedRows';
import type { CommitWriter } from './transferPages';

type Params = Partial<Record<string, string>>;
type LoadEvent = ServerLoadEvent<Params, PageAccess & Record<string, unknown>>;
type ActionEvent = RequestEvent<Params>;

/** A collection, or the one that a route's parameters name. */
type CollectionOf = AdminCollection | ((params: Params) => AdminCollection);

/** Writes a transfer's commit with the admin's writer, in one transaction. */
export type TransferWriter = (
  writer: ReturnType<typeof createAdminWriter>,
  commit: ImportCommit
) => ReturnType<CommitWriter>;

/** Makes what reads a transfer's stored rows with the admin's writer. @default the rows of the format's collections */
export type TransferReader = (
  writer: ReturnType<typeof createAdminWriter>,
  locales: ReadonlyArray<string>
) => StoredReader;

/**
 * The list page's load, which reads the query from the address.
 * @param collection - The collection.
 */
export function collectionListLoad(collection: AdminCollection) {
  return async ({ fetch, locals, parent, url }: LoadEvent) =>
    loadCollectionList(collection, createAdminWriter({ fetch, locals }), await parent(), url.searchParams);
}

/**
 * The list page of a collection that is exported and imported: its load, and `exportRows`, `checkImport` and `commitImport`.
 * @param collection - The collection.
 * @param transfer - Its export and import.
 * @param write - See {@link TransferWriter}.
 * @param reader - See {@link TransferReader}.
 */
export function collectionListRoute(
  collection: AdminCollection,
  transfer: CollectionTransfer,
  write: TransferWriter,
  reader?: TransferReader
) {
  return { load: collectionListLoad(collection), actions: transferActions(transfer, write, reader) };
}

/**
 * The actions of an export and import: `exportRows`, `checkImport` and `commitImport`.
 * @param transfer - The export and import.
 * @param write - See {@link TransferWriter}.
 * @param reader - See {@link TransferReader}.
 */
export function transferActions(transfer: CollectionTransfer, write: TransferWriter, reader?: TransferReader) {
  return {
    exportRows: adminFormAction((_event: ActionEvent, form, writer) =>
      exportRows(transfer, writer, projectLocales(), form, reader?.(writer, projectLocales()))
    ),
    checkImport: adminFormAction((_event: ActionEvent, form, writer) =>
      checkImport(transfer, writer, form, projectLocales(), reader?.(writer, projectLocales()))
    ),
    commitImport: adminFormAction((_event: ActionEvent, form, writer) =>
      commitImport(
        transfer,
        writer,
        form,
        projectLocales(),
        (commit) => write(writer, commit),
        reader?.(writer, projectLocales())
      )
    )
  };
}

/**
 * The page a row is created on: its load and `save`, which redirects with `?created`.
 * @param collection - The collection.
 * @param next - The page that opens after the create: the list, or a function from the new row's id and the route's parameters to the page.
 */
export function collectionNewRoute(
  collection: CollectionOf,
  next: Route | ((id: string, params: Params) => Exclude<RouteOptions, Route>)
) {
  return {
    load: async ({ fetch, locals, params, parent }: LoadEvent) =>
      loadCollectionEditor(collectionOf(collection, params), createAdminWriter({ fetch, locals }), await parent()),
    actions: {
      save: adminFormAction(async ({ params }: ActionEvent, form, writer) => {
        const reply = await createRow(collectionOf(collection, params), writer, form, projectLocales());
        if (!('type' in reply)) return reply;
        const target = typeof next === 'function' ? next(reply.id, params) : { route: next };
        // A server action has no current page to carry params over from, so the project the URL names is passed on by hand.
        const href = buildRoute({ ...target, project: params.project, locale: getLocale() });
        redirect(303, withOutcome(href, 'created'));
      })
    }
  };
}

/**
 * The page a row is edited on: its load, `save`, `previewDelete` and `delete`.
 * @param collection - The collection.
 * @param rowParam - The route's parameter that holds the row's id. @default 'id'
 */
export function collectionRowRoute<TParam extends string = 'id'>(
  collection: CollectionOf,
  rowParam: TParam = 'id' as TParam
) {
  type RowParams = Params & Record<TParam, string>;
  return {
    load: async ({ fetch, locals, params, parent }: ServerLoadEvent<RowParams, PageAccess & Record<string, unknown>>) =>
      loadCollectionEditor(
        collectionOf(collection, params),
        createAdminWriter({ fetch, locals }),
        await parent(),
        params[rowParam],
        () => createDataProvider({ fetch, locals }).getQuestionData({ locale: getLocale() })
      ),
    actions: {
      save: adminFormAction(({ params }: RequestEvent<RowParams>, form, writer) =>
        saveRow(collectionOf(collection, params), writer, form, params[rowParam], projectLocales())
      ),
      previewDelete: adminFormAction(({ params }: RequestEvent<RowParams>, _form, writer) =>
        previewDelete(collectionOf(collection, params), writer, params[rowParam])
      ),
      delete: adminFormAction(({ params }: RequestEvent<RowParams>, form, writer) =>
        deleteRow(collectionOf(collection, params), writer, form, params[rowParam])
      )
    }
  };
}

function collectionOf(collection: CollectionOf, params: Params): AdminCollection {
  return typeof collection === 'function' ? collection(params) : collection;
}
