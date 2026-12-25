import type { TrackedTransfer } from '../collectionTransfer';

export type CollectionTransferActionsProps = {
  /**
   * The export and import.
   */
  transfer: TrackedTransfer;
  /**
   * The start of the `data-testid`s.
   */
  testId: string;
  /**
   * Called with what was done, in words, once a file is downloaded, or an import is saved and the page's data is read again.
   */
  onDone: (message: string) => void;
};
