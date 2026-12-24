import type { AdminPageProps } from '#lib/admin/components/page/index.ts';
import type { CollectionRow, CollectionTable, RowDeletion, VoterVisibility } from '#lib/api/adminWriter.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';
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
  | { type: 'deletion'; deletion: RowDeletion }
  | { type: 'deleted' }
  | null
  | undefined;

/**
 * What the editor of an entity is given besides the row.
 */
export type EntityEditorData = {
  /**
   * What decides, besides its confirmation, whether voters see the entity.
   */
  visibility: VoterVisibility;
  /**
   * The project's questions, for a stored entity whose type answers them, else null.
   */
  questions: DPDataType['questions'] | null;
  /**
   * The addresses of the stored images, by the names of their inputs.
   */
  imageUrls: Readonly<Record<string, string>>;
};

export type CollectionEditorProps = Omit<AdminPageProps, 'title' | 'children'> & {
  /**
   * The collection.
   */
  collection: AdminCollection;
  /**
   * What the page's load answered: the row, null for a new one, and the rows its fields can refer to, null when nothing was read, and for an entity what {@link EntityEditorData} tells.
   */
  data: { row: CollectionRow | null; references: ReferenceNames | null; entity?: EntityEditorData | null };
  /**
   * What the page's `save` action last answered.
   */
  form?: CollectionEditorReply;
  /**
   * The address of the collection's list, where Cancel, Back and a delete go.
   */
  listHref: string;
  /**
   * The page Back and Cancel go to instead of the list, with the words of Back.
   */
  back?: { href: string; text: string };
  /**
   * The address of the page of a row that a derived field names. Without it the names are plain text.
   */
  referenceHref?: (collection: CollectionTable, id: string) => string;
};

export type CollectionFormProps = Pick<CollectionEditorProps, 'collection' | 'form' | 'listHref' | 'referenceHref'> & {
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
  entity?: EntityEditorData | null;
  /**
   * The row as the page loaded it, or null for a new one.
   */
  row: CollectionRow | null;
  /**
   * The rows the fields can refer to.
   */
  references: ReferenceNames;
};
