import type { AdminDialogProps } from '#lib/admin/components/dialog/index.ts';
import type { TransferDescription } from '../importDescription.type';
import type { ExportedReply } from '../importPlan.type';
import type { ImportPostAction } from '../importSession.svelte';

/** A file format the export writes. */
export type ExportFormat = 'xlsx' | 'csv' | 'json';

/** What an export saved: the file's name and format, and the reply it was made from. */
export type ExportOutcome = { fileName: string; format: ExportFormat; reply: ExportedReply };

export type ExportDialogProps = Omit<
  AdminDialogProps,
  'title' | 'children' | 'actions' | 'confirmLabel' | 'onConfirm' | 'confirmTestId' | 'autofocusId'
> & {
  /**
   * The export.
   */
  description: TransferDescription;
  /**
   * Posts a form action of the page; the dialog posts the description's export action when it opens.
   */
  postAction: ImportPostAction;
  /**
   * The project's locales, default first: a CSV or XLSX file has a column per locale for each localized field.
   */
  locales: ReadonlyArray<string>;
  /**
   * The number of rows of each collection, by the collection's `key`, which the scope sentence states.
   */
  counts: Readonly<Record<string, number>>;
  /**
   * Called once the download has started, before the dialog closes.
   */
  onExported?: (outcome: ExportOutcome) => void;
};
