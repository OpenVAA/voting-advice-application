import type { Snippet } from 'svelte';
import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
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
  | { type: 'refused'; reason: 'not-found' | 'invalid' | 'storage-full' }
  | { type: 'refused'; reason: 'parent-required' | 'parent-unconfirmed' | 'shape' | 'mode' | 'contestant-limit' }
  | { type: 'refused'; reason: 'nominations'; nominations: ContradictingNominations }
  | { type: 'error'; error: string }
  // The other actions of the page, and a create without a code to show, never leave their answer on it.
  | { type: 'created'; id: string; code: string | null }
  | { type: 'deletion'; deletion: RowDeletion }
  | { type: 'deleted' }
  | { type: 'deleteRefused'; reason: 'inUse' | 'changed' }
  | null
  | undefined;

/**
 * Fields of the page's own in the form, saved with the row.
 */
export type CollectionFormExtra = {
  /**
   * The fields, given a function to call after a change that no `input` or `change` event tells of.
   */
  fields: Snippet<[() => void]>;
  /**
   * Called before a save. Answers what is wrong with the fields, which keeps the form from being sent.
   */
  check?: () => Array<ErrorSummaryItem>;
};

/**
 * What the editor of an entity is given besides the row.
 */
export type EntityEditorData = {
  /**
   * What decides, besides its confirmation, whether voters see the entity.
   */
  visibility: VoterVisibility;
  /**
   * How many confirmed nominations are under the entity's own, which lose their confirmation when the entity loses its.
   */
  confirmedUnder: number;
  /**
   * The project's questions, for a stored entity whose type answers them, else null.
   */
  questions: DPDataType['questions'] | null;
  /**
   * The addresses of the stored images, by the names of their inputs.
   */
  imageUrls: Readonly<Record<string, string>>;
};

/**
 * What an editor page loads: the row, null for a new one, the rows its fields can refer to, or null when nothing was read, and what the editor of an entity is given besides.
 */
export type CollectionEditorData = {
  row: CollectionRow | null;
  references: ReferenceNames | null;
  entity?: EntityEditorData | null;
};

export type CollectionEditorProps = Omit<AdminPageProps, 'title' | 'children'> & {
  /**
   * The collection.
   */
  collection: AdminCollection;
  /**
   * What the page's load answered.
   */
  data: CollectionEditorData;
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
  /**
   * Fields of the page's own.
   */
  extra?: CollectionFormExtra;
  /**
   * What the page shows below the form.
   */
  children?: Snippet;
};

export type CollectionFormProps = Pick<
  CollectionEditorProps,
  'collection' | 'form' | 'listHref' | 'referenceHref' | 'extra'
> & {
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
