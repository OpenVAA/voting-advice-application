/**
 * The loads and actions of a described collection's three pages, the list, the new row and one row, as each page's `+page.server.ts` exports them. They read the request and hand it to the functions of `collectionPages.ts`, whose answers they give; every action runs the admin gate first, as `adminFormAction` does.
 */

import { redirect } from '@sveltejs/kit';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import {
  checkImport,
  commitImport,
  createRow,
  deleteRow,
  exportRows,
  loadCollectionEditor,
  loadCollectionList,
  previewDelete,
  saveRow
} from './collectionPages';
import { adminFormAction } from './requireAdminAction';
import type { RequestEvent, ServerLoadEvent } from '@sveltejs/kit';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type { ImportCommit } from '#lib/admin/collections/import/importPlan.type.ts';
import type { Route } from '#lib/routes/index.ts';
import type { CommitWriter, PageAccess } from './collectionPages';

type Params = Partial<Record<string, string>>;
type RowParams = Params & { id: string };
type LoadEvent = ServerLoadEvent<Params, PageAccess & Record<string, unknown>>;
type ActionEvent = RequestEvent<Params>;

/** Writes a transfer's commit with the admin's writer, in one transaction. */
export type TransferWriter = (
  writer: ReturnType<typeof createAdminWriter>,
  commit: ImportCommit
) => ReturnType<CommitWriter>;

/**
 * The list page: its load, which reads the query from the address, and `exportRows`, `checkImport` and `commitImport`.
 * @param collection - The collection.
 * @param transfer - Its export and import.
 * @param write - See {@link TransferWriter}.
 */
export function collectionListRoute(collection: AdminCollection, transfer: CollectionTransfer, write: TransferWriter) {
  return {
    load: async ({ fetch, locals, parent, url }: LoadEvent) =>
      loadCollectionList(collection, createAdminWriter({ fetch, locals }), await parent(), url.searchParams),
    actions: {
      exportRows: adminFormAction((_event: ActionEvent, _form, writer) =>
        exportRows(transfer, writer, projectLocales())
      ),
      checkImport: adminFormAction((_event: ActionEvent, form, writer) =>
        checkImport(transfer, writer, form, projectLocales())
      ),
      commitImport: adminFormAction((_event: ActionEvent, form, writer) =>
        commitImport(transfer, writer, form, projectLocales(), (commit) => write(writer, commit))
      )
    }
  };
}

/**
 * The page a row is created on: its load and `save`, which redirects to the list with `?created=<id>`.
 * @param collection - The collection.
 * @param listRoute - The list page.
 */
export function collectionNewRoute(collection: AdminCollection, listRoute: Route) {
  return {
    load: async ({ fetch, locals, parent }: LoadEvent) =>
      loadCollectionEditor(collection, createAdminWriter({ fetch, locals }), await parent()),
    actions: {
      save: adminFormAction(async ({ params }: ActionEvent, form, writer) => {
        const reply = await createRow(collection, writer, form, projectLocales());
        if (!('type' in reply)) return reply;
        // A server action has no current page to carry params over from, so the project the URL names is passed on by hand.
        const list = buildRoute({ route: listRoute, project: params.project, locale: getLocale() });
        redirect(303, `${list}?created=${encodeURIComponent(reply.id)}`);
      })
    }
  };
}

/**
 * The page a row is edited on, whose route names the row by its `id` parameter: its load, `save`, `previewDelete` and `delete`.
 * @param collection - The collection.
 */
export function collectionRowRoute(collection: AdminCollection) {
  return {
    load: async ({ fetch, locals, params, parent }: ServerLoadEvent<RowParams, PageAccess & Record<string, unknown>>) =>
      loadCollectionEditor(collection, createAdminWriter({ fetch, locals }), await parent(), params.id),
    actions: {
      save: adminFormAction(({ params }: RequestEvent<RowParams>, form, writer) =>
        saveRow(collection, writer, form, params.id, projectLocales())
      ),
      previewDelete: adminFormAction(({ params }: RequestEvent<RowParams>, _form, writer) =>
        previewDelete(collection, writer, params.id)
      ),
      delete: adminFormAction(({ params }: RequestEvent<RowParams>, form, writer) =>
        deleteRow(collection, writer, form, params.id)
      )
    }
  };
}
