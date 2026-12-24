import type { CollectionTransfer } from '../collectionTransfer';

export type CollectionTransferActionsProps = {
  /**
   * The export and import.
   */
  transfer: CollectionTransfer;
  /**
   * The start of the `data-testid`s.
   */
  testId: string;
  /**
   * Whether there is anything to export. @default true
   */
  exportable?: boolean;
  /**
   * Called with what was done, in words, once a file is downloaded, or an import is saved and the page's data is read again.
   */
  onDone: (message: string) => void;
};
