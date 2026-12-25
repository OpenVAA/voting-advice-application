import type { AdminPageProps } from '#lib/admin/components/page/index.ts';
import type { AdminCollection, CollectionQuery } from '../collectionDescription';
import type { CollectionListPage } from '../collectionListPage';
import type { TrackedTransfer } from '../collectionTransfer';

/**
 * What a list page loads. `page` is null when nothing was read, `error` true when a read failed.
 */
export type CollectionListData = { query: CollectionQuery; page: CollectionListPage | null; error: boolean };

export type CollectionPageProps = Omit<AdminPageProps, 'title' | 'children' | 'ingress'> & {
  /**
   * The collection.
   */
  collection: AdminCollection;
  /**
   * The export and import of the collection. Without it the page offers neither.
   */
  transfer?: TrackedTransfer;
  /**
   * What the page's load answered.
   */
  data: CollectionListData;
  /**
   * The address of the page a row is created on. Without it no row can be added.
   */
  newHref?: string;
  /**
   * The address of a row's editor.
   */
  rowHref: (id: string) => string;
};
