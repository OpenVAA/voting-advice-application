import type { AdminPageProps } from '#lib/admin/components/page/index.ts';
import type { AdminCollection, CollectionQuery } from '../collectionDescription';
import type { CollectionListPage } from '../collectionPage';
import type { CollectionTransfer } from '../collectionTransfer';

export type CollectionPageProps = Omit<AdminPageProps, 'title' | 'children' | 'ingress'> & {
  /**
   * The collection.
   */
  collection: AdminCollection;
  /**
   * The export and import of the collection. Without it the page offers neither.
   */
  transfer?: CollectionTransfer;
  /**
   * What the page's load answered.
   */
  data: { query: CollectionQuery; page: CollectionListPage | null; error: boolean };
  /**
   * The address of the page a row is created on. Without it no row can be added.
   */
  newHref?: string;
  /**
   * The address of a row's editor.
   */
  rowHref: (id: string) => string;
};
