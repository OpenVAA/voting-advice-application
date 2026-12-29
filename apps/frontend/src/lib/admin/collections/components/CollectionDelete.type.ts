import type { AdminCollection } from '../collectionDescription';

export type CollectionDeleteProps = {
  /**
   * The description of the row's collection.
   */
  collection: AdminCollection;
  /**
   * The row.
   */
  id: string;
  /**
   * The row's name, which a grave delete asks for.
   */
  rowName: string;
  /**
   * Why the row is not offered for deletion, or empty. Bindable, for the page to show it beside its Delete button.
   */
  refusal?: string;
  /**
   * Called when the dialog closes after the row was deleted.
   */
  onDeleted: () => void;
};
