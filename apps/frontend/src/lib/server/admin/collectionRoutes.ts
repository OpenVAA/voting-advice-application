/**
 * The loads of a described collection's three pages, the list, the new row and one row, as each page's `+page.server.ts` exports them. They read the request and hand it to the functions of `collectionPages.ts`.
 *
 * A route that serves several collections gives a function from its parameters to the collection.
 */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { loadCollectionEditor, loadCollectionList } from './collectionPages';
import type { ServerLoadEvent } from '@sveltejs/kit';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type { PageAccess } from './collectionPages';

type Params = Partial<Record<string, string>>;
type LoadEvent = ServerLoadEvent<Params, PageAccess & Record<string, unknown>>;

/** A collection, or the one that a route's parameters name. */
type CollectionOf = AdminCollection | ((params: Params) => AdminCollection);

/**
 * The list page's load, which reads the query from the address.
 * @param collection - The collection.
 */
export function collectionListLoad(collection: AdminCollection) {
  return async ({ fetch, locals, parent, url }: LoadEvent) =>
    loadCollectionList(collection, createAdminWriter({ fetch, locals }), await parent(), url.searchParams);
}

/**
 * The load of the page a row is created on.
 * @param collection - The collection.
 */
export function collectionNewLoad(collection: CollectionOf) {
  return async ({ fetch, locals, params, parent }: LoadEvent) =>
    loadCollectionEditor(collectionOf(collection, params), createAdminWriter({ fetch, locals }), await parent());
}

/**
 * The load of the page a row is edited on.
 * @param collection - The collection.
 * @param rowParam - The route's parameter that holds the row's id. @default 'id'
 */
export function collectionRowLoad<TParam extends string = 'id'>(
  collection: CollectionOf,
  rowParam: TParam = 'id' as TParam
) {
  type RowParams = Params & Record<TParam, string>;
  return async ({ fetch, locals, params, parent }: ServerLoadEvent<RowParams, PageAccess & Record<string, unknown>>) =>
    loadCollectionEditor(
      collectionOf(collection, params),
      createAdminWriter({ fetch, locals }),
      await parent(),
      params[rowParam],
      () => createDataProvider({ fetch, locals }).getQuestionData({ locale: getLocale() })
    );
}

function collectionOf(collection: CollectionOf, params: Params): AdminCollection {
  return typeof collection === 'function' ? collection(params) : collection;
}
