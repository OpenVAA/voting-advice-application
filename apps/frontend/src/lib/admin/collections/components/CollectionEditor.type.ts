import type { AdminPageProps } from '#lib/admin/components/page/index.ts';
import type { CollectionRow, StructureDeletion } from '#lib/api/adminWriter.ts';
import type { ReferenceNames } from '../cellText';
import type { AdminCollection } from '../collectionDescription';
import type { CollectionFormError, CollectionFormValues, ContradictingNominations } from '../collectionForm';

/**
 * What the page's `save` action last answered, as the page's `form` prop holds it.
 */
export type CollectionEditorReply =
  | { type: 'invalid'; errors: Array<CollectionFormError>; values: CollectionFormValues }
  | { type: 'changed'; current: CollectionRow }
  | { type: 'saved'; version: string }
  | { type: 'refused'; reason: 'not-found' | 'inUse' | 'invalid' | 'changed' }
  | { type: 'refused'; reason: 'nominations'; nominations: ContradictingNominations }
  | { type: 'error'; error: string }
  // The other actions of the page, and a create, never leave their answer on it.
  | { type: 'created'; id: string }
  | { type: 'deletion'; deletion: StructureDeletion }
  | { type: 'deleted' }
  | null
  | undefined;

export type CollectionEditorProps = Omit<AdminPageProps, 'title' | 'children'> & {
  /**
   * The collection.
   */
  collection: AdminCollection;
  /**
   * What the page's load answered: the row, null for a new one, and the rows its fields can refer to, null when nothing was read.
   */
  data: { row: CollectionRow | null; references: ReferenceNames | null };
  /**
   * What the page's `save` action last answered.
   */
  form?: CollectionEditorReply;
  /**
   * The address of the collection's list, where Cancel, Back and a delete go.
   */
  listHref: string;
};

export type CollectionFormProps = Pick<CollectionEditorProps, 'collection' | 'form' | 'listHref'> & {
  /**
   * The row as the page loaded it, or null for a new one.
   */
  row: CollectionRow | null;
  /**
   * The rows the fields can refer to.
   */
  references: ReferenceNames;
};
